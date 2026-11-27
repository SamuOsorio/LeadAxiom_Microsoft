"""Proceso de trabajos persistentes: consulta catastral y evaluación ambiental.

Se ejecuta como hilo de la API o como proceso: `python -m app.worker`.
Los trabajos se toman con un arriendo; si el proceso muere, el arriendo vence
y el trabajo se retoma sin duplicar evaluaciones (clave única por geometría,
periodo y método).
"""
from __future__ import annotations

import json
import logging
import os
import subprocess
import tempfile
import threading
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from . import config, db, geo
from .estado import conexion
from .sync import METODO_AMBIENTAL, PERIODO_INICIO

log = logging.getLogger("leadaxiom.worker")


class ErrorReintentable(Exception):
    pass


def _iso(dt: datetime) -> str:
    return dt.isoformat(timespec="seconds")


def tomar_trabajo(conn) -> dict | None:
    ahora = datetime.now(timezone.utc)
    with db.escritura(conn):
        r = conn.execute(
            """SELECT * FROM trabajos
               WHERE (estado IN ('pendiente','error') AND proxima_ejecucion <= :t)
                  OR (estado = 'procesando' AND bloqueado_hasta < :t)
               ORDER BY creado_en LIMIT 1""",
            {"t": _iso(ahora)},
        ).fetchone()
        if not r:
            return None
        conn.execute(
            """UPDATE trabajos SET estado = 'procesando', intentos = intentos + 1, bloqueado_hasta = ?,
                      actualizado_en = ?, seq = ? WHERE id = ?""",
            (_iso(ahora + timedelta(seconds=config.ARRIENDO_SEG)), _iso(ahora), db.siguiente_seq(conn), r["id"]),
        )
        return dict(r) | {"intentos": r["intentos"] + 1}


def _terminar(conn, trabajo_id: str) -> None:
    conn.execute(
        "UPDATE trabajos SET estado = 'terminado', error = NULL, bloqueado_hasta = NULL, actualizado_en = ?, "
        "seq = ? WHERE id = ?",
        (db.ahora(), db.siguiente_seq(conn), trabajo_id),
    )


def _fallar(conn, t: dict, error: str) -> None:
    espera = min(30 * 2 ** (t["intentos"] - 1), 3600)
    with db.escritura(conn):
        conn.execute(
            """UPDATE trabajos SET estado = 'error', error = ?, bloqueado_hasta = NULL, proxima_ejecucion = ?,
                      actualizado_en = ?, seq = ? WHERE id = ?""",
            (error[:300], _iso(datetime.now(timezone.utc) + timedelta(seconds=espera)), db.ahora(),
             db.siguiente_seq(conn), t["id"]),
        )


# --- Catastro --------------------------------------------------------------

def _extracto() -> dict:
    return json.loads(Path(config.EXTRACTO_CATASTRO).read_text())


def procesar_catastro(conn, t: dict) -> None:
    ref = conn.execute("SELECT * FROM referencias_prediales WHERE id = ?", (t["ref_id"],)).fetchone()
    if not ref:
        with db.escritura(conn):
            _terminar(conn, t["id"])
        return
    time.sleep(min(config.PAUSA_SIMULACION_SEG, 1.5))
    extracto = _extracto()
    coincidencias = [f for f in extracto["features"] if f["properties"].get("npn") == ref["codigo"]]
    procedencia_base = f"{extracto['metadata']['aviso']} Vigencia {extracto['metadata']['vigencia']}."
    with db.escritura(conn):
        seq = db.siguiente_seq(conn)
        if not coincidencias:
            conn.execute(
                """UPDATE referencias_prediales SET estado_busqueda = 'sin_coincidencia', detalle = ?,
                          procedencia = ?, actualizado_en = ?, seq = ? WHERE id = ?""",
                ("el número no aparece en el extracto catastral", procedencia_base, db.ahora(), seq, ref["id"]),
            )
        elif len(coincidencias) > 1:
            conn.execute(
                """UPDATE referencias_prediales SET estado_busqueda = 'ambiguo', detalle = ?, procedencia = ?,
                          actualizado_en = ?, seq = ? WHERE id = ?""",
                (f"{len(coincidencias)} terrenos con el mismo número: requiere revisión", procedencia_base,
                 db.ahora(), seq, ref["id"]),
            )
        else:
            f = coincidencias[0]
            try:
                g = geo.normalizar(f)
            except geo.GeometriaInvalida as e:
                conn.execute(
                    """UPDATE referencias_prediales SET estado_busqueda = 'error', detalle = ?, actualizado_en = ?,
                              seq = ? WHERE id = ?""",
                    (f"geometría catastral inválida: {e}", db.ahora(), seq, ref["id"]),
                )
                _terminar(conn, t["id"])
                return
            props = f["properties"]
            procedencia = (f"{props['gestor']} · terreno {props['id_fuente']} · vigencia {props['vigencia']}. "
                           f"{extracto['metadata']['aviso']}")
            conn.execute(
                """UPDATE referencias_prediales SET estado_busqueda = 'encontrado', gestor = ?, procedencia = ?,
                          detalle = NULL, actualizado_en = ?, seq = ? WHERE id = ?""",
                (props["gestor"], procedencia, db.ahora(), seq, ref["id"]),
            )
            version = conn.execute(
                "SELECT COALESCE(MAX(version),0)+1 FROM geometrias WHERE finca_id = ? AND tipo = 'lindero_catastral'",
                (ref["finca_id"],),
            ).fetchone()[0]
            conn.execute("UPDATE geometrias SET vigente = 0, estado_revision = 'historica', seq = ? "
                         "WHERE finca_id = ? AND tipo = 'lindero_catastral' AND vigente = 1", (seq, ref["finca_id"]))
            conn.execute(
                "INSERT INTO geometrias VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (str(uuid.uuid4()), ref["finca_id"], "lindero_catastral", ref["id"], version, db.a_json(g),
                 geo.area_ha(g), "catastro", procedencia, 1, "propuesta", "proceso-catastro", db.ahora(),
                 db.siguiente_seq(conn)),
            )
        _terminar(conn, t["id"])


# --- Evaluación ambiental -------------------------------------------------

COLORES = {"VERDE": "verde", "AMARILLO": "amarillo", "ROJO": "rojo", "GRIS": "gris"}


def evaluar_simulado(geom: dict) -> dict:
    time.sleep(config.PAUSA_SIMULACION_SEG)
    return {
        "resultado": "verde",
        "razones": ["SIMULACIÓN para la demostración: no se consultaron fuentes satelitales"],
        "fuentes": [],
        "procedencia": "Simulación LeadAxiom (LEADAXIOM_SATELITE=simulado). No usar como evidencia.",
        "simulacion": True,
        "evidencia": None,
    }


def evaluar_prototipo(geom: dict) -> dict:
    """Ejecuta el prototipo del semáforo (fuentes reales: JRC, Planetary Computer, GFW)."""
    with tempfile.TemporaryDirectory() as tmp:
        entrada = Path(tmp) / "parcela.geojson"
        salida = Path(tmp) / "evidencia.json"
        entrada.write_text(json.dumps({"type": "Feature", "properties": {}, "geometry": geom}))
        try:
            proc = subprocess.run(
                ["uv", "run", "--quiet", str(config.SCRIPT_SEMAFORO), "--geojson", str(entrada),
                 "--salida", str(salida)],
                capture_output=True, text=True, timeout=900, env=os.environ.copy(),
            )
        except (OSError, subprocess.TimeoutExpired) as e:
            raise ErrorReintentable(f"no se pudo ejecutar el prototipo: {e}")
        if proc.returncode != 0 or not salida.exists():
            raise ErrorReintentable((proc.stderr or proc.stdout or "fallo del prototipo").strip()[-250:])
        ev = json.loads(salida.read_text())
    palabra = ev["semaforo"].split()[-1].upper()
    fuentes = ["JRC Global Forest Cover 2020 v4"]
    if ev.get("worldcover_2020"):
        fuentes.append("ESA WorldCover 2020")
    if ev.get("lulc"):
        fuentes.append("Esri/IO LULC anual")
    if ev.get("sentinel2_ndvi"):
        fuentes.append("Sentinel-2 L2A (NDVI)")
    if (ev.get("gfw") or {}).get("estado") == "ok":
        fuentes.append("GFW integrated alerts (GLAD-L, GLAD-S2, RADD)")
    ev.pop("geometria", None)
    if isinstance(ev.get("sentinel2_ndvi"), dict):
        ev["sentinel2_ndvi"] = {k: v for k, v in ev["sentinel2_ndvi"].items() if not k.startswith("items")}
    return {
        "resultado": COLORES.get(palabra, "gris"),
        "razones": ev.get("razones", []),
        "fuentes": fuentes,
        "procedencia": f"Prototipo semáforo satelital LeadAxiom, ejecutado {ev.get('generado')}",
        "simulacion": False,
        "evidencia": ev,
    }


def procesar_ambiental(conn, t: dict) -> None:
    g = conn.execute("SELECT * FROM geometrias WHERE id = ?", (t["ref_id"],)).fetchone()
    if not g:
        with db.escritura(conn):
            _terminar(conn, t["id"])
        return
    geom = json.loads(g["geojson"])
    # Fuera de cualquier transacción: las consultas externas pueden tardar.
    res = evaluar_prototipo(geom) if config.MODO_SATELITE == "prototipo" else evaluar_simulado(geom)
    eval_id = str(uuid.uuid4())
    if res["evidencia"]:
        destino = config.ARCHIVOS / "evidencias"
        destino.mkdir(parents=True, exist_ok=True)
        (destino / f"{eval_id}.json").write_text(json.dumps(res["evidencia"], ensure_ascii=False, indent=1))
    with db.escritura(conn):
        vigente = conn.execute("SELECT vigente FROM geometrias WHERE id = ?", (g["id"],)).fetchone()["vigente"]
        conn.execute(
            """INSERT OR IGNORE INTO evaluaciones VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (eval_id, g["finca_id"], g["id"], g["version"], PERIODO_INICIO, datetime.now(timezone.utc).date().isoformat(),
             METODO_AMBIENTAL, db.a_json(res["fuentes"]), res["resultado"], db.a_json(res["razones"]),
             db.a_json(res["evidencia"]) if res["evidencia"] else None, res["procedencia"],
             1 if res["simulacion"] else 0, vigente, db.ahora(), db.siguiente_seq(conn)),
        )
        _terminar(conn, t["id"])


PROCESADORES = {"catastro": procesar_catastro, "ambiental": procesar_ambiental}


def ejecutar_uno(conn=None) -> bool:
    conn = conn or conexion()
    t = tomar_trabajo(conn)
    if not t:
        return False
    try:
        PROCESADORES[t["tipo"]](conn, t)
        log.info("trabajo %s %s terminado", t["tipo"], t["id"])
    except Exception as e:  # noqa: BLE001 — todo error queda registrado y se reintenta
        log.warning("trabajo %s %s falló: %s", t["tipo"], t["id"], e)
        _fallar(conn, t, str(e) or e.__class__.__name__)
    return True


def bucle(parar: threading.Event) -> None:
    while not parar.is_set():
        try:
            if not ejecutar_uno():
                parar.wait(1.0)
        except Exception:  # noqa: BLE001
            log.exception("error en el proceso de trabajos")
            parar.wait(3.0)


def iniciar_hilo() -> tuple[threading.Thread, threading.Event]:
    parar = threading.Event()
    hilo = threading.Thread(target=bucle, args=(parar,), name="leadaxiom-trabajos", daemon=True)
    hilo.start()
    return hilo, parar


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    conn = conexion()
    db.inicializar(conn)
    log.info("proceso de trabajos iniciado (modo satélite: %s)", config.MODO_SATELITE)
    try:
        bucle(threading.Event())
    except KeyboardInterrupt:
        pass
