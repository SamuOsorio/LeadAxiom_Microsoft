"""Lecturas autorizadas: fincas, entregas, lotes, pendientes, evidencias y cambios."""
from __future__ import annotations

import json
import sqlite3
from typing import Any

from . import db
from .auth import Usuario

ORDEN_SEMAFORO = {"rojo": 4, "amarillo": 3, "incompleto": 2, "verde": 1}


def _geojson(r: sqlite3.Row | None) -> dict | None:
    if not r:
        return None
    d = dict(r)
    d["geojson"] = json.loads(d["geojson"])
    return d


def _evaluacion(r: sqlite3.Row | None) -> dict | None:
    if not r:
        return None
    d = dict(r)
    d["fuentes"] = json.loads(d["fuentes"])
    d["razones"] = json.loads(d["razones"])
    d["simulacion"] = bool(d["simulacion"])
    d["vigente"] = bool(d["vigente"])
    d.pop("evidencia", None)
    return d


def estado_finca(conn: sqlite3.Connection, finca_id: str, mostrar_predial: bool) -> dict[str, Any]:
    """Identidad, geometrías vigentes, evaluación vigente y pendientes de una finca."""
    f = conn.execute(
        """SELECT f.*, p.nombre AS productor_nombre FROM fincas f
           JOIN productores p ON p.id = f.productor_id WHERE f.id = ?""",
        (finca_id,),
    ).fetchone()
    ref = conn.execute(
        "SELECT * FROM referencias_prediales WHERE finca_id = ? ORDER BY actualizado_en DESC LIMIT 1", (finca_id,)
    ).fetchone()
    lindero = conn.execute(
        "SELECT * FROM geometrias WHERE finca_id = ? AND tipo = 'lindero_catastral' AND vigente = 1", (finca_id,)
    ).fetchone()
    parcela = conn.execute(
        "SELECT * FROM geometrias WHERE finca_id = ? AND tipo = 'parcela_produccion' AND vigente = 1", (finca_id,)
    ).fetchone()
    evaluacion = None
    trabajo_amb = None
    if parcela:
        evaluacion = conn.execute(
            "SELECT * FROM evaluaciones WHERE geometria_id = ? AND vigente = 1 ORDER BY creado_en DESC LIMIT 1",
            (parcela["id"],),
        ).fetchone()
        trabajo_amb = conn.execute(
            "SELECT estado, intentos, error FROM trabajos WHERE tipo = 'ambiental' AND ref_id = ?", (parcela["id"],)
        ).fetchone()
    historicas = conn.execute(
        """SELECT e.id, e.resultado, e.geometria_version, e.creado_en, e.simulacion FROM evaluaciones e
           WHERE e.finca_id = ? AND e.vigente = 0 ORDER BY e.creado_en DESC""",
        (finca_id,),
    ).fetchall()

    pendientes: list[dict[str, str]] = []

    def pend(codigo: str, mensaje: str, nivel: str = "pendiente") -> None:
        pendientes.append({"codigo": codigo, "mensaje": mensaje, "nivel": nivel})

    if not ref or ref["estado_busqueda"] == "no_aplica":
        if not parcela:
            pend("predial_sin_numero", "Sin número predial: levantar el polígono con GPS o importar GeoJSON")
    elif ref["estado_busqueda"] == "pendiente":
        pend("catastro_pendiente", "Consulta catastral pendiente")
    elif ref["estado_busqueda"] in ("sin_coincidencia", "ambiguo", "error") and not parcela:
        nombres = {"sin_coincidencia": "sin coincidencia en catastro", "ambiguo": "coincidencia ambigua",
                   "error": "error en la consulta"}
        pend(f"catastro_{ref['estado_busqueda']}",
             f"Catastro: {nombres[ref['estado_busqueda']]}" + (f" — {ref['detalle']}" if ref["detalle"] else ""),
             "revision")

    if not parcela:
        if lindero:
            pend("lindero_por_confirmar", "Lindero catastral recibido: falta confirmar el área cafetera en el mapa")
        else:
            pend("parcela_sin_confirmar", "Parcela de producción sin confirmar")
    else:
        if parcela["estado_revision"] == "requiere_revision":
            pend("parcela_revision", "La parcela requiere revisión (no coincide con el lindero esperado)", "revision")
        if not evaluacion:
            if trabajo_amb and trabajo_amb["estado"] == "error":
                pend("evaluacion_error", f"Evaluación satelital con error reintentable ({trabajo_amb['error']})",
                     "revision")
            elif trabajo_amb and trabajo_amb["estado"] == "procesando":
                pend("evaluacion_procesando", "Evaluación satelital en proceso")
            else:
                pend("evaluacion_pendiente", "Evaluación satelital pendiente")
        else:
            if evaluacion["simulacion"]:
                pend("evaluacion_simulada", "Resultado SIMULADO: no es evidencia; ejecutar la evaluación real",
                     "revision")
            if evaluacion["resultado"] == "gris":
                pend("evidencia_insuficiente", "Evidencia satelital insuficiente: priorizar visita de campo")
            elif evaluacion["resultado"] in ("amarillo", "rojo"):
                pend("evaluacion_revision",
                     "Señal de cambio de cobertura: requiere revisión humana" if evaluacion["resultado"] == "amarillo"
                     else "Varias fuentes coinciden: investigación y visita de campo", "revision")

    # Semáforo de la finca
    if evaluacion and not evaluacion["simulacion"]:
        semaforo = evaluacion["resultado"]
        if semaforo == "gris":
            semaforo = "incompleto"
    else:
        semaforo = "incompleto"
    if evaluacion and evaluacion["resultado"] in ("amarillo", "rojo"):
        semaforo = evaluacion["resultado"]

    referencia = None
    if ref:
        referencia = dict(ref)
        if not mostrar_predial and referencia.get("codigo"):
            referencia["codigo"] = None
            referencia["oculto"] = True

    return {
        "finca": {
            "id": f["id"], "nombre": f["nombre"], "municipio": f["municipio"], "departamento": f["departamento"],
            "vereda": f["vereda"], "hectareas_declaradas": f["hectareas_declaradas"],
            "productor": f["productor_nombre"],
            "punto": {"lat": f["punto_lat"], "lon": f["punto_lon"]} if f["punto_lat"] is not None else None,
        },
        "referencia": referencia,
        "lindero": _geojson(lindero),
        "parcela": _geojson(parcela),
        "evaluacion": _evaluacion(evaluacion),
        "evaluaciones_historicas": db.filas(historicas),
        "trabajo_ambiental": db.fila(trabajo_amb),
        "pendientes": pendientes,
        "semaforo": semaforo,
    }


def alcance_predial(conn: sqlite3.Connection, u: Usuario, lote_id: str | None = None) -> bool:
    if u.es_campo:
        return True
    if lote_id:
        r = conn.execute(
            "SELECT alcance FROM accesos_compartidos WHERE lote_id = ? AND organizacion_id = ?",
            (lote_id, u.organizacion_id),
        ).fetchone()
        return bool(r and r["alcance"] == "expediente_completo")
    return False


def detalle_lote(conn: sqlite3.Connection, u: Usuario, lote_id: str) -> dict[str, Any]:
    lote = conn.execute(
        """SELECT l.*, a.nombre AS acopio_nombre, a.municipio AS acopio_municipio,
                  a.ultima_sincronizacion FROM lotes l JOIN acopios a ON a.id = l.acopio_id WHERE l.id = ?""",
        (lote_id,),
    ).fetchone()
    mostrar_predial = alcance_predial(conn, u, lote_id)
    comps = conn.execute(
        """SELECT c.peso_g AS asignado_g, e.id AS entrega_id, e.peso_g, e.humedad, e.factor_rendimiento,
                  e.recibido_en, e.finca_id, e.parcela_id
           FROM componentes c JOIN entregas e ON e.id = c.entrega_id
           WHERE c.lote_id = ? ORDER BY e.recibido_en""",
        (lote_id,),
    ).fetchall()
    fincas: dict[str, dict] = {}
    componentes = []
    for c in comps:
        if c["finca_id"] not in fincas:
            fincas[c["finca_id"]] = estado_finca(conn, c["finca_id"], mostrar_predial) | {"asignado_g": 0}
        ef = fincas[c["finca_id"]]
        ef["asignado_g"] += c["asignado_g"]
        pend_entrega = []
        if not c["parcela_id"] and ef["parcela"]:
            pend_entrega.append({"codigo": "entrega_sin_parcela",
                                 "mensaje": "Entrega recibida antes de confirmar la parcela: vincular origen",
                                 "nivel": "pendiente"})
        componentes.append({
            "entrega": {"id": c["entrega_id"], "peso_g": c["peso_g"], "humedad": c["humedad"],
                        "factor_rendimiento": c["factor_rendimiento"], "recibido_en": c["recibido_en"],
                        "parcela_id": c["parcela_id"]},
            "asignado_g": c["asignado_g"],
            "finca_id": c["finca_id"],
            "pendientes": pend_entrega,
        })
    lista_fincas = list(fincas.values())
    semaforo = "verde"
    for ef in lista_fincas:
        if ORDEN_SEMAFORO[ef["semaforo"]] > ORDEN_SEMAFORO[semaforo]:
            semaforo = ef["semaforo"]
    pendientes = [
        {"finca_id": ef["finca"]["id"], "finca": ef["finca"]["nombre"], **p}
        for ef in lista_fincas for p in ef["pendientes"]
    ] + [
        {"finca_id": c["finca_id"], "entrega_id": c["entrega"]["id"], "finca": fincas[c["finca_id"]]["finca"]["nombre"],
         **p}
        for c in componentes for p in c["pendientes"]
    ]
    compartido = []
    if u.es_campo:
        compartido = db.filas(conn.execute(
            """SELECT a.organizacion_id, o.nombre, a.alcance, a.autorizado_en FROM accesos_compartidos a
               JOIN organizaciones o ON o.id = a.organizacion_id WHERE a.lote_id = ?""",
            (lote_id,),
        ))
    return {
        "id": lote["id"], "codigo": lote["codigo"], "estado": lote["estado"], "creado_en": lote["creado_en"],
        "despachado_en": lote["despachado_en"], "destino": lote["destino"],
        "acopio": {"nombre": lote["acopio_nombre"], "municipio": lote["acopio_municipio"],
                   "ultima_sincronizacion": lote["ultima_sincronizacion"]},
        "total_g": sum(c["asignado_g"] for c in componentes),
        "componentes": componentes,
        "fincas": lista_fincas,
        "semaforo": semaforo,
        "pendientes": pendientes,
        "compartido_con": compartido,
        "muestra_predial": mostrar_predial,
    }


def resumen_lotes(conn: sqlite3.Connection, u: Usuario) -> list[dict[str, Any]]:
    if u.es_campo:
        ids = [r[0] for r in conn.execute(
            "SELECT id FROM lotes WHERE acopio_id = ? ORDER BY creado_en DESC", (u.acopio_id,))]
    else:
        ids = [r[0] for r in conn.execute(
            """SELECT l.id FROM lotes l JOIN accesos_compartidos a ON a.lote_id = l.id
               WHERE a.organizacion_id = ? ORDER BY l.creado_en DESC""", (u.organizacion_id,))]
    salida = []
    for lid in ids:
        d = detalle_lote(conn, u, lid)
        salida.append({
            "id": d["id"], "codigo": d["codigo"], "estado": d["estado"], "creado_en": d["creado_en"],
            "despachado_en": d["despachado_en"], "total_g": d["total_g"], "fincas": len(d["fincas"]),
            "entregas": len(d["componentes"]), "semaforo": d["semaforo"], "pendientes": len(d["pendientes"]),
            "acopio": d["acopio"],
            "composicion": [{"finca": f["finca"]["nombre"], "asignado_g": f["asignado_g"],
                             "semaforo": f["semaforo"]} for f in d["fincas"]],
        })
    return salida


TABLAS_CAMBIOS = {
    "productores": "SELECT * FROM productores WHERE acopio_id = :a AND seq > :c",
    "fincas": "SELECT * FROM fincas WHERE acopio_id = :a AND seq > :c",
    "referencias": """SELECT r.* FROM referencias_prediales r JOIN fincas f ON f.id = r.finca_id
                      WHERE f.acopio_id = :a AND r.seq > :c""",
    "geometrias": """SELECT g.* FROM geometrias g JOIN fincas f ON f.id = g.finca_id
                     WHERE f.acopio_id = :a AND g.seq > :c""",
    "entregas": "SELECT * FROM entregas WHERE acopio_id = :a AND seq > :c",
    "lotes": "SELECT * FROM lotes WHERE acopio_id = :a AND seq > :c",
    "evaluaciones": """SELECT e.id, e.finca_id, e.geometria_id, e.geometria_version, e.periodo_inicio,
                              e.periodo_fin, e.metodo, e.fuentes, e.resultado, e.razones, e.procedencia,
                              e.simulacion, e.vigente, e.creado_en, e.seq
                       FROM evaluaciones e JOIN fincas f ON f.id = e.finca_id
                       WHERE f.acopio_id = :a AND e.seq > :c""",
    "trabajos": """SELECT t.id, t.tipo, t.ref_id, t.finca_id, t.estado, t.intentos, t.error, t.actualizado_en,
                          t.seq FROM trabajos t JOIN fincas f ON f.id = t.finca_id
                   WHERE f.acopio_id = :a AND t.seq > :c""",
    "accesos": """SELECT x.* FROM accesos_compartidos x JOIN lotes l ON l.id = x.lote_id
                  WHERE l.acopio_id = :a AND x.seq > :c""",
}


def cambios(conn: sqlite3.Connection, u: Usuario, cursor: int) -> dict[str, Any]:
    tope = conn.execute("SELECT valor FROM contador WHERE nombre = 'seq'").fetchone()[0]
    salida: dict[str, Any] = {}
    for nombre, sql in TABLAS_CAMBIOS.items():
        salida[nombre] = db.filas(conn.execute(sql, {"a": u.acopio_id, "c": cursor}))
    for g in salida["geometrias"]:
        g["geojson"] = json.loads(g["geojson"])
    for e in salida["evaluaciones"]:
        e["fuentes"] = json.loads(e["fuentes"])
        e["razones"] = json.loads(e["razones"])
    lote_ids = [l["id"] for l in salida["lotes"]]
    salida["componentes"] = db.filas(conn.execute(
        f"SELECT * FROM componentes WHERE lote_id IN ({','.join('?' * len(lote_ids))})", lote_ids
    )) if lote_ids else []
    acopio = db.fila(conn.execute("SELECT * FROM acopios WHERE id = ?", (u.acopio_id,)).fetchone())
    exportadoras = db.filas(conn.execute("SELECT id, nombre FROM organizaciones WHERE tipo = 'exportadora'"))
    return {"cursor": tope, "cambios": salida, "acopio": acopio, "exportadoras": exportadoras}
