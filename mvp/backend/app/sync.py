"""Procesamiento idempotente de operaciones enviadas por los dispositivos.

Cada operación se procesa en su propia transacción. La misma transacción guarda
el movimiento y el comprobante (hash + respuesta). Un reintento con el mismo
UUID, actor y contenido devuelve la respuesta guardada.
"""
from __future__ import annotations

import hashlib
import json
import re
import sqlite3
import uuid
from typing import Any, Callable

from . import db, geo
from .auth import Usuario
from .estado import conexion

VERSION_ESQUEMA = 1
METODO_AMBIENTAL = "semaforo-prototipo-v0.3"
PERIODO_INICIO = "2020-12-31"  # fecha de corte EUDR


class Rechazo(Exception):
    def __init__(self, estado: str, mensaje: str, detalle: dict | None = None):
        super().__init__(mensaje)
        self.estado = estado
        self.mensaje = mensaje
        self.detalle = detalle or {}


def hash_operacion(tipo: str, version: int, payload: dict) -> str:
    return hashlib.sha256(db.a_json({"tipo": tipo, "v": version, "payload": payload}).encode()).hexdigest()


def _uuid(v: Any, campo: str) -> str:
    try:
        return str(uuid.UUID(str(v)))
    except (ValueError, TypeError):
        raise Rechazo("invalida", f"{campo} no es un UUID válido")


def _texto(p: dict, campo: str, requerido: bool = True, maximo: int = 200) -> str | None:
    v = p.get(campo)
    if v is None or (isinstance(v, str) and not v.strip()):
        if requerido:
            raise Rechazo("invalida", f"falta {campo}")
        return None
    if not isinstance(v, str) or len(v) > maximo:
        raise Rechazo("invalida", f"{campo} inválido")
    return v.strip()


def _acopio(conn: sqlite3.Connection, u: Usuario) -> sqlite3.Row:
    if not u.es_campo or not u.acopio_id:
        raise Rechazo("denegada", "tu rol no permite registrar en el acopio")
    return conn.execute("SELECT * FROM acopios WHERE id = ?", (u.acopio_id,)).fetchone()


def _exigir_dispositivo_operativo(conn: sqlite3.Connection, u: Usuario, dispositivo: str) -> sqlite3.Row:
    acopio = _acopio(conn, u)
    if not acopio["dispositivo_autorizado"] or acopio["dispositivo_autorizado"] != dispositivo:
        raise Rechazo("denegada", "este equipo no está autorizado para mover inventario del acopio",
                      {"dispositivo": dispositivo})
    return acopio


def _finca_del_acopio(conn: sqlite3.Connection, u: Usuario, finca_id: str) -> sqlite3.Row:
    f = conn.execute("SELECT * FROM fincas WHERE id = ?", (finca_id,)).fetchone()
    if not f:
        raise Rechazo("dependencia_pendiente", "la finca todavía no está registrada en el servidor",
                      {"depende_de": finca_id})
    if f["acopio_id"] != u.acopio_id:
        raise Rechazo("denegada", "la finca pertenece a otro acopio")
    return f


def crear_trabajo(conn: sqlite3.Connection, tipo: str, clave: str, ref_id: str, finca_id: str) -> None:
    t = db.ahora()
    conn.execute(
        """INSERT OR IGNORE INTO trabajos(id, tipo, clave, ref_id, finca_id, estado, proxima_ejecucion,
                                          creado_en, actualizado_en, seq)
           VALUES (?,?,?,?,?, 'pendiente', ?, ?, ?, ?)""",
        (str(uuid.uuid4()), tipo, clave, ref_id, finca_id, t, t, t, db.siguiente_seq(conn)),
    )


NPN = re.compile(r"^\d{30}$")
ANTERIOR = re.compile(r"^\d{15,25}$")


# --- Manejadores -------------------------------------------------------------

def op_finca_crear(conn, u: Usuario, dispositivo: str, p: dict) -> dict:
    acopio = _acopio(conn, u)
    prod = p.get("productor") or {}
    finca = p.get("finca") or {}
    ref = p.get("referencia")
    prod_id = _uuid(prod.get("id"), "productor.id")
    finca_id = _uuid(finca.get("id"), "finca.id")
    t = db.ahora()

    existente = conn.execute("SELECT acopio_id FROM productores WHERE id = ?", (prod_id,)).fetchone()
    if existente and existente["acopio_id"] != acopio["id"]:
        raise Rechazo("denegada", "el productor pertenece a otro acopio")
    if not existente:
        conn.execute(
            "INSERT INTO productores VALUES (?,?,?,?,?,?,?)",
            (prod_id, acopio["id"], _texto(prod, "nombre"), _texto(prod, "documento", False, 30), u.id, t,
             db.siguiente_seq(conn)),
        )
    if conn.execute("SELECT 1 FROM fincas WHERE id = ?", (finca_id,)).fetchone():
        raise Rechazo("conflicto_contenido", "ya existe una finca con ese identificador")

    punto = finca.get("punto") or {}
    lat, lon = punto.get("lat"), punto.get("lon")
    if lat is not None and not (isinstance(lat, (int, float)) and isinstance(lon, (int, float))
                                and -90 <= lat <= 90 and -180 <= lon <= 180):
        raise Rechazo("invalida", "punto GPS inválido")
    ha = finca.get("hectareas_declaradas")
    if ha is not None and not (isinstance(ha, (int, float)) and 0 < ha < 1000):
        raise Rechazo("invalida", "hectáreas declaradas inválidas")
    municipio = _texto(finca, "municipio")
    conn.execute(
        "INSERT INTO fincas VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (finca_id, prod_id, acopio["id"], _texto(finca, "nombre"), municipio,
         _texto(finca, "departamento"), _texto(finca, "vereda", False), ha, lat, lon, u.id, t,
         db.siguiente_seq(conn)),
    )

    resultado = {"finca_id": finca_id, "productor_id": prod_id}
    if ref:
        ref_id = _uuid(ref.get("id"), "referencia.id")
        tipo = ref.get("tipo_identificador", "npn")
        if tipo not in ("npn", "anterior", "sin_numero"):
            raise Rechazo("invalida", "tipo de identificador predial inválido")
        codigo = ref.get("codigo")
        if codigo is not None and not isinstance(codigo, str):
            raise Rechazo("invalida", "el número predial se envía como texto")
        codigo = (codigo or "").strip() or None
        estado, detalle = "pendiente", None
        if tipo == "sin_numero" or not codigo:
            estado, detalle = "no_aplica", "sin número predial: ruta asistida (GPS o GeoJSON)"
        elif tipo == "npn" and not NPN.match(codigo):
            estado, detalle = "error", f"el NPN debe tener 30 dígitos (recibidos {len(codigo)})"
        elif tipo == "anterior" and not ANTERIOR.match(codigo):
            estado, detalle = "error", "código predial anterior con formato no reconocido"
        conn.execute(
            "INSERT INTO referencias_prediales VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (ref_id, finca_id, _texto(ref, "municipio", False) or municipio, codigo, tipo, None, estado,
             None, detalle, t, db.siguiente_seq(conn)),
        )
        if estado == "pendiente":
            crear_trabajo(conn, "catastro", f"catastro:{ref_id}", ref_id, finca_id)
        resultado["referencia"] = {"id": ref_id, "estado_busqueda": estado, "detalle": detalle}
    return resultado


def op_geometria_crear(conn, u: Usuario, dispositivo: str, p: dict) -> dict:
    _acopio(conn, u)
    geom_id = _uuid(p.get("id"), "id")
    finca = _finca_del_acopio(conn, u, _uuid(p.get("finca_id"), "finca_id"))
    tipo = p.get("tipo", "parcela_produccion")
    if tipo not in ("parcela_produccion", "lindero_catastral"):
        raise Rechazo("invalida", "tipo de geometría inválido")
    fuente = p.get("fuente")
    if fuente not in ("mapa", "gps", "importado", "lindero_completo"):
        raise Rechazo("invalida", "fuente de la geometría inválida")
    try:
        g = geo.normalizar(p.get("geojson"))
    except geo.GeometriaInvalida as e:
        raise Rechazo("invalida", f"geometría inválida: {e}")
    area = geo.area_ha(g)
    if area <= 0:
        raise Rechazo("invalida", "la geometría no tiene área")

    t = db.ahora()
    version = conn.execute(
        "SELECT COALESCE(MAX(version), 0) + 1 FROM geometrias WHERE finca_id = ? AND tipo = ?",
        (finca["id"], tipo),
    ).fetchone()[0]
    estado = "confirmada" if tipo == "parcela_produccion" else "propuesta"
    motivo = None
    lindero = conn.execute(
        "SELECT * FROM geometrias WHERE finca_id = ? AND tipo = 'lindero_catastral' AND vigente = 1",
        (finca["id"],),
    ).fetchone()
    if tipo == "parcela_produccion" and lindero and area > lindero["area_ha"] * 1.1:
        estado, motivo = "requiere_revision", "la parcela supera el área del lindero catastral"

    # Versión anterior → histórica; su evaluación deja de estar vigente.
    previas = conn.execute(
        "SELECT id FROM geometrias WHERE finca_id = ? AND tipo = ? AND vigente = 1", (finca["id"], tipo)
    ).fetchall()
    for prev in previas:
        seq = db.siguiente_seq(conn)
        conn.execute("UPDATE geometrias SET vigente = 0, estado_revision = 'historica', seq = ? WHERE id = ?",
                     (seq, prev["id"]))
        conn.execute("UPDATE evaluaciones SET vigente = 0, seq = ? WHERE geometria_id = ? AND vigente = 1",
                     (seq, prev["id"]))
    procedencia = _texto(p, "procedencia", False, 500) or {
        "mapa": "delimitada por el técnico sobre el mapa con el productor",
        "gps": "levantada con GPS de campo",
        "importado": "GeoJSON importado",
        "lindero_completo": "el área cafetera coincide con el lindero catastral",
    }[fuente]
    conn.execute(
        "INSERT INTO geometrias VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (geom_id, finca["id"], tipo, None, version, db.a_json(g), area, fuente, procedencia, 1, estado,
         u.id, t, db.siguiente_seq(conn)),
    )
    if tipo == "parcela_produccion":
        if lindero and lindero["estado_revision"] == "propuesta":
            conn.execute("UPDATE geometrias SET estado_revision = 'confirmada', seq = ? WHERE id = ?",
                         (db.siguiente_seq(conn), lindero["id"]))
        crear_trabajo(conn, "ambiental", f"ambiental:{geom_id}:{PERIODO_INICIO}:{METODO_AMBIENTAL}",
                      geom_id, finca["id"])
    return {"geometria_id": geom_id, "version": version, "area_ha": area, "estado_revision": estado,
            "motivo": motivo}


def op_entrega_crear(conn, u: Usuario, dispositivo: str, p: dict) -> dict:
    acopio = _exigir_dispositivo_operativo(conn, u, dispositivo)
    entrega_id = _uuid(p.get("id"), "id")
    finca = _finca_del_acopio(conn, u, _uuid(p.get("finca_id"), "finca_id"))
    peso = p.get("peso_g")
    if not isinstance(peso, int) or isinstance(peso, bool) or not (0 < peso <= 5_000_000):
        raise Rechazo("invalida", "el peso debe ser un entero positivo en gramos (máx. 5 t)")
    humedad = p.get("humedad")
    if humedad is not None and not (isinstance(humedad, (int, float)) and 0 <= humedad <= 100):
        raise Rechazo("invalida", "humedad fuera de rango")
    factor = p.get("factor_rendimiento")
    if factor is not None and not (isinstance(factor, (int, float)) and 0 < factor < 200):
        raise Rechazo("invalida", "factor de rendimiento fuera de rango")
    if conn.execute("SELECT 1 FROM entregas WHERE id = ?", (entrega_id,)).fetchone():
        raise Rechazo("conflicto_contenido", "ya existe una entrega con ese identificador")
    parcela = conn.execute(
        """SELECT id FROM geometrias WHERE finca_id = ? AND tipo = 'parcela_produccion' AND vigente = 1
           AND estado_revision IN ('confirmada','requiere_revision')""",
        (finca["id"],),
    ).fetchone()
    conn.execute(
        "INSERT INTO entregas VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        (entrega_id, acopio["id"], finca["id"], parcela["id"] if parcela else None, peso, humedad, factor,
         _texto(p, "recibido_en"), u.id, dispositivo, db.siguiente_seq(conn)),
    )
    return {"entrega_id": entrega_id, "peso_g": peso}


def saldo_entrega(conn: sqlite3.Connection, entrega_id: str) -> int:
    r = conn.execute(
        "SELECT e.peso_g - COALESCE((SELECT SUM(peso_g) FROM componentes WHERE entrega_id = e.id), 0) "
        "FROM entregas e WHERE e.id = ?",
        (entrega_id,),
    ).fetchone()
    return r[0] if r else 0


def op_lote_crear(conn, u: Usuario, dispositivo: str, p: dict) -> dict:
    acopio = _exigir_dispositivo_operativo(conn, u, dispositivo)
    lote_id = _uuid(p.get("id"), "id")
    codigo = _texto(p, "codigo", maximo=40)
    comps = p.get("componentes")
    if not isinstance(comps, list) or not comps:
        raise Rechazo("invalida", "el lote necesita al menos un componente")
    if conn.execute("SELECT 1 FROM lotes WHERE id = ? OR codigo = ?", (lote_id, codigo)).fetchone():
        raise Rechazo("conflicto_contenido", "ya existe un lote con ese identificador o código")
    vistos: set[str] = set()
    total = 0
    for c in comps:
        eid = _uuid(c.get("entrega_id"), "componente.entrega_id")
        if eid in vistos:
            raise Rechazo("invalida", "una entrega aparece dos veces en el lote")
        vistos.add(eid)
        peso = c.get("peso_g")
        if not isinstance(peso, int) or isinstance(peso, bool) or peso <= 0:
            raise Rechazo("invalida", "cada asignación debe ser un entero positivo en gramos")
        e = conn.execute("SELECT acopio_id FROM entregas WHERE id = ?", (eid,)).fetchone()
        if not e:
            raise Rechazo("dependencia_pendiente", "una entrega del lote no ha llegado al servidor",
                          {"depende_de": eid})
        if e["acopio_id"] != acopio["id"]:
            raise Rechazo("denegada", "la entrega pertenece a otro acopio")
        saldo = saldo_entrega(conn, eid)
        if peso > saldo:
            raise Rechazo("conflicto_saldo", "la asignación supera el saldo disponible de la entrega",
                          {"entrega_id": eid, "saldo_g": saldo, "solicitado_g": peso})
        total += peso
    conn.execute(
        "INSERT INTO lotes VALUES (?,?,?,?,?,?,?,?,?,?)",
        (lote_id, codigo, acopio["id"], _texto(p, "creado_en"), u.id, dispositivo, "consolidado", None, None,
         db.siguiente_seq(conn)),
    )
    conn.executemany(
        "INSERT INTO componentes VALUES (?,?,?)",
        [(lote_id, str(uuid.UUID(c["entrega_id"])), c["peso_g"]) for c in comps],
    )
    return {"lote_id": lote_id, "codigo": codigo, "total_g": total}


def op_lote_despachar(conn, u: Usuario, dispositivo: str, p: dict) -> dict:
    acopio = _exigir_dispositivo_operativo(conn, u, dispositivo)
    lote_id = _uuid(p.get("lote_id"), "lote_id")
    lote = conn.execute("SELECT * FROM lotes WHERE id = ?", (lote_id,)).fetchone()
    if not lote:
        raise Rechazo("dependencia_pendiente", "el lote no ha llegado al servidor", {"depende_de": lote_id})
    if lote["acopio_id"] != acopio["id"]:
        raise Rechazo("denegada", "el lote pertenece a otro acopio")
    if lote["estado"] == "despachado":
        raise Rechazo("invalida", "el lote ya fue despachado")
    conn.execute(
        "UPDATE lotes SET estado = 'despachado', despachado_en = ?, destino = ?, seq = ? WHERE id = ?",
        (_texto(p, "despachado_en"), _texto(p, "destino"), db.siguiente_seq(conn), lote_id),
    )
    return {"lote_id": lote_id, "estado": "despachado"}


def op_lote_compartir(conn, u: Usuario, dispositivo: str, p: dict) -> dict:
    acopio = _acopio(conn, u)
    if u.rol != "operador":
        raise Rechazo("denegada", "solo el operador del acopio autoriza compartir un lote")
    acceso_id = _uuid(p.get("id"), "id")
    lote_id = _uuid(p.get("lote_id"), "lote_id")
    org_id = _uuid(p.get("organizacion_id"), "organizacion_id")
    lote = conn.execute("SELECT acopio_id FROM lotes WHERE id = ?", (lote_id,)).fetchone()
    if not lote:
        raise Rechazo("dependencia_pendiente", "el lote no ha llegado al servidor", {"depende_de": lote_id})
    if lote["acopio_id"] != acopio["id"]:
        raise Rechazo("denegada", "el lote pertenece a otro acopio")
    org = conn.execute("SELECT tipo FROM organizaciones WHERE id = ?", (org_id,)).fetchone()
    if not org or org["tipo"] != "exportadora":
        raise Rechazo("invalida", "solo se comparte con una exportadora registrada")
    alcance = p.get("alcance", "expediente_sin_predial")
    if alcance not in ("expediente_sin_predial", "expediente_completo"):
        raise Rechazo("invalida", "alcance inválido")
    conn.execute(
        """INSERT INTO accesos_compartidos VALUES (?,?,?,?,?,?,?)
           ON CONFLICT(lote_id, organizacion_id) DO UPDATE SET alcance = excluded.alcance, seq = excluded.seq""",
        (acceso_id, lote_id, org_id, alcance, u.id, db.ahora(), db.siguiente_seq(conn)),
    )
    return {"lote_id": lote_id, "organizacion_id": org_id}


MANEJADORES: dict[str, Callable[..., dict]] = {
    "finca.crear": op_finca_crear,
    "geometria.crear": op_geometria_crear,
    "entrega.crear": op_entrega_crear,
    "lote.crear": op_lote_crear,
    "lote.despachar": op_lote_despachar,
    "lote.compartir": op_lote_compartir,
}


def procesar(u: Usuario, dispositivo: str, op: dict) -> dict:
    op_id = op.get("id")
    try:
        op_id = _uuid(op_id, "id de la operación")
        tipo = op.get("tipo")
        if tipo not in MANEJADORES:
            raise Rechazo("invalida", f"tipo de operación desconocido: {tipo}")
        version = op.get("version_esquema")
        if version != VERSION_ESQUEMA:
            raise Rechazo("invalida", f"versión de esquema no soportada: {version}")
        payload = op.get("payload")
        if not isinstance(payload, dict):
            raise Rechazo("invalida", "payload inválido")
        h = hash_operacion(tipo, version, payload)
        conn = conexion()
        with db.escritura(conn):
            previa = conn.execute("SELECT * FROM sync_ops WHERE id = ?", (op_id,)).fetchone()
            if previa:
                if previa["actor"] == u.id and previa["hash"] == h:
                    resp = json.loads(previa["respuesta"])
                    resp["repetida"] = True
                    return resp
                raise Rechazo("conflicto_contenido",
                              "este identificador ya se usó con otro contenido; se conserva el registro aceptado")
            resultado = MANEJADORES[tipo](conn, u, dispositivo, payload)
            resp = {"id": op_id, "estado": "aceptada", "resultado": resultado, "confirmado_en": db.ahora()}
            conn.execute(
                "INSERT INTO sync_ops VALUES (?,?,?,?,?,?,?,?,?)",
                (op_id, u.id, dispositivo, tipo, version, h, db.a_json(payload), db.a_json(resp), db.ahora()),
            )
            conn.execute("UPDATE acopios SET ultima_sincronizacion = ? WHERE id = ?", (db.ahora(), u.acopio_id))
            return resp
    except Rechazo as r:
        return {"id": op_id, "estado": r.estado, "mensaje": r.mensaje, "detalle": r.detalle}
