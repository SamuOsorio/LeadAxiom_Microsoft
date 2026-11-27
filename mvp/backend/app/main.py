"""API FastAPI del MVP de trazabilidad del café."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.middleware.sessions import SessionMiddleware

from . import config, consultas, db, expediente, seed, sync, worker
from .auth import (Usuario, cargar_usuario, exigir_campo, no_encontrado, puede_ver_entrega, puede_ver_finca,
                   puede_ver_lote, usuario_actual, usuario_escritura, verificar_pin)
from .estado import conexion

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")


@asynccontextmanager
async def ciclo(app: FastAPI):
    conn = conexion()
    db.inicializar(conn)
    seed.sembrar(conn)
    parar = None
    if config.WORKER_EN_API:
        _, parar = worker.iniciar_hilo()
    yield
    if parar:
        parar.set()


app = FastAPI(title="LeadAxiom · trazabilidad del café", version="0.1.0", lifespan=ciclo)
app.add_middleware(SessionMiddleware, secret_key=config.SECRET, session_cookie="leadaxiom_sesion",
                   max_age=12 * 3600, same_site="lax", https_only=config.COOKIE_SEGURA)


@app.middleware("http")
async def sin_cache_api(request: Request, call_next):
    resp = await call_next(request)
    if request.url.path.startswith("/api/"):
        resp.headers["Cache-Control"] = "no-store"
    return resp


# --- Salud y sesión ------------------------------------------------------------

@app.get("/api/health")
def health():
    conexion().execute("SELECT 1").fetchone()
    return {"ok": True, "hora": db.ahora(), "modo_satelite": config.MODO_SATELITE}


class Ingreso(BaseModel):
    usuario: str = Field(max_length=40)
    pin: str = Field(max_length=12)


@app.post("/api/sesion")
def iniciar_sesion(datos: Ingreso, request: Request):
    r = conexion().execute("SELECT id, pin_hash FROM usuarios WHERE usuario = ?",
                           (datos.usuario.strip().lower(),)).fetchone()
    if not r or not verificar_pin(datos.pin, r["pin_hash"]):
        raise HTTPException(401, "Usuario o PIN incorrectos")
    request.session.clear()
    request.session["uid"] = r["id"]
    return cargar_usuario(r["id"]).publico()


@app.get("/api/sesion")
def sesion(u: Usuario = Depends(usuario_actual)):
    return u.publico()


@app.delete("/api/sesion")
def cerrar_sesion(request: Request):
    request.session.clear()
    return {"ok": True}


@app.get("/api/demo/usuarios")
def usuarios_demo():
    """Ayuda de la pantalla de ingreso (solo escenario de demostración)."""
    conn = conexion()
    filas = conn.execute(
        "SELECT u.usuario, u.nombre, u.rol, o.nombre AS organizacion FROM usuarios u "
        "JOIN organizaciones o ON o.id = u.organizacion_id ORDER BY u.rol, u.usuario").fetchall()
    pines = {u: p for _, u, _, p, _, _ in seed.USUARIOS_DEMO}
    return [dict(f) | {"pin": pines.get(f["usuario"])} for f in filas]


# --- Dispositivo operativo -------------------------------------------------------

def _dispositivo(request: Request) -> str:
    d = request.headers.get(config.CABECERA_DISPOSITIVO, "").strip()
    if not d or len(d) > 64:
        raise HTTPException(400, "Falta el identificador del dispositivo")
    return d


@app.post("/api/acopio/dispositivo")
def autorizar_dispositivo(request: Request, u: Usuario = Depends(usuario_escritura)):
    if not u.es_campo or u.rol != "operador":
        raise HTTPException(403, "Solo el operador del acopio autoriza equipos")
    disp = _dispositivo(request)
    conn = conexion()
    with db.escritura(conn):
        actual = conn.execute("SELECT dispositivo_autorizado FROM acopios WHERE id = ?", (u.acopio_id,)).fetchone()[0]
        if actual and actual != disp:
            raise HTTPException(409, "Ya hay otro equipo autorizado. Sincronízalo y revoca su autorización primero.")
        conn.execute("UPDATE acopios SET dispositivo_autorizado = ?, seq = ? WHERE id = ?",
                     (disp, db.siguiente_seq(conn), u.acopio_id))
    return {"dispositivo_autorizado": disp}


@app.post("/api/acopio/dispositivo/revocar")
def revocar_dispositivo(u: Usuario = Depends(usuario_escritura)):
    if not u.es_campo or u.rol != "operador":
        raise HTTPException(403, "Solo el operador del acopio revoca equipos")
    conn = conexion()
    with db.escritura(conn):
        conn.execute("UPDATE acopios SET dispositivo_autorizado = NULL, seq = ? WHERE id = ?",
                     (db.siguiente_seq(conn), u.acopio_id))
    return {"dispositivo_autorizado": None}


# --- Sincronización --------------------------------------------------------------

class Operacion(BaseModel):
    id: str
    tipo: str
    version_esquema: int
    payload: dict


class Lote(BaseModel):
    operaciones: list[Operacion] = Field(max_length=50)


@app.post("/api/sync")
def sincronizar(datos: Lote, request: Request, u: Usuario = Depends(usuario_escritura)):
    disp = _dispositivo(request)
    return {"resultados": [sync.procesar(u, disp, op.model_dump()) for op in datos.operaciones],
            "servidor": db.ahora()}


@app.get("/api/changes")
def cambios(cursor: int = 0, u: Usuario = Depends(exigir_campo)):
    return consultas.cambios(conexion(), u, cursor)


# --- Lecturas --------------------------------------------------------------------

@app.get("/api/lotes")
def lotes(u: Usuario = Depends(usuario_actual)):
    return consultas.resumen_lotes(conexion(), u)


def _lote(u: Usuario, lote_id: str) -> dict:
    if not puede_ver_lote(u, lote_id):
        raise no_encontrado()
    return consultas.detalle_lote(conexion(), u, lote_id)


@app.get("/api/lotes/{lote_id}")
def lote(lote_id: str, u: Usuario = Depends(usuario_actual)):
    return _lote(u, lote_id)


@app.get("/api/lotes/{lote_id}/pendientes")
def pendientes(lote_id: str, u: Usuario = Depends(usuario_actual)):
    d = _lote(u, lote_id)
    return {"lote_id": lote_id, "codigo": d["codigo"], "pendientes": d["pendientes"]}


@app.get("/api/lotes/{lote_id}/evidencias")
def evidencias(lote_id: str, u: Usuario = Depends(usuario_actual)):
    d = _lote(u, lote_id)
    return {"lote_id": lote_id, "codigo": d["codigo"], "evidencias": [
        {"finca_id": f["finca"]["id"], "finca": f["finca"]["nombre"], "evaluacion": f["evaluacion"],
         "historicas": f["evaluaciones_historicas"]} for f in d["fincas"]]}


@app.get("/api/lotes/{lote_id}/expediente")
def pdf_expediente(lote_id: str, request: Request, u: Usuario = Depends(usuario_actual)):
    d = _lote(u, lote_id)
    url = str(request.base_url).rstrip("/") + f"/lote/{lote_id}"
    return Response(expediente.generar(d, url), media_type="application/pdf",
                    headers={"Content-Disposition": f'inline; filename="expediente-{d["codigo"]}.pdf"'})


@app.get("/api/fincas/{finca_id}")
def finca(finca_id: str, u: Usuario = Depends(usuario_actual)):
    if not puede_ver_finca(u, finca_id):
        raise no_encontrado()
    conn = conexion()
    d = consultas.estado_finca(conn, finca_id, consultas.alcance_predial(conn, u))
    filtro = "" if u.es_campo else (
        " AND e.id IN (SELECT c.entrega_id FROM componentes c JOIN accesos_compartidos a ON a.lote_id = c.lote_id "
        "WHERE a.organizacion_id = :org)")
    d["entregas"] = db.filas(conn.execute(
        "SELECT e.id, e.peso_g, e.humedad, e.recibido_en FROM entregas e WHERE e.finca_id = :f" + filtro +
        " ORDER BY e.recibido_en DESC", {"f": finca_id, "org": u.organizacion_id}))
    return d


@app.post("/api/fincas/{finca_id}/consulta-predial")
def reintentar_consulta(finca_id: str, u: Usuario = Depends(usuario_escritura)):
    if not u.es_campo or not puede_ver_finca(u, finca_id):
        raise no_encontrado()
    conn = conexion()
    with db.escritura(conn):
        ref = conn.execute("SELECT * FROM referencias_prediales WHERE finca_id = ? AND codigo IS NOT NULL "
                           "ORDER BY actualizado_en DESC LIMIT 1", (finca_id,)).fetchone()
        if not ref:
            raise HTTPException(409, "La finca no tiene número predial registrado")
        conn.execute("UPDATE referencias_prediales SET estado_busqueda = 'pendiente', detalle = NULL, seq = ? "
                     "WHERE id = ?", (db.siguiente_seq(conn), ref["id"]))
        conn.execute("DELETE FROM trabajos WHERE clave = ? AND estado IN ('terminado','error')",
                     (f"catastro:{ref['id']}",))
        sync.crear_trabajo(conn, "catastro", f"catastro:{ref['id']}", ref["id"], finca_id)
    return {"ok": True}


@app.get("/api/entregas/{entrega_id}")
def entrega(entrega_id: str, u: Usuario = Depends(usuario_actual)):
    if not puede_ver_entrega(u, entrega_id):
        raise no_encontrado()
    conn = conexion()
    e = db.fila(conn.execute("SELECT id, finca_id, parcela_id, peso_g, humedad, factor_rendimiento, recibido_en "
                             "FROM entregas WHERE id = ?", (entrega_id,)).fetchone())
    filtro = "" if u.es_campo else (
        " AND c.lote_id IN (SELECT lote_id FROM accesos_compartidos WHERE organizacion_id = :org)")
    e["asignaciones"] = db.filas(conn.execute(
        "SELECT c.lote_id, l.codigo, c.peso_g FROM componentes c JOIN lotes l ON l.id = c.lote_id "
        "WHERE c.entrega_id = :e" + filtro, {"e": entrega_id, "org": u.organizacion_id}))
    e["saldo_g"] = sync.saldo_entrega(conn, entrega_id) if u.es_campo else None
    e["finca"] = consultas.estado_finca(conn, e["finca_id"], consultas.alcance_predial(conn, u))["finca"]
    return e


@app.exception_handler(HTTPException)
async def error_http(request: Request, exc: HTTPException):
    return JSONResponse({"detail": exc.detail}, status_code=exc.status_code)


# --- PWA compilada (mismo dominio) -----------------------------------------------

if config.FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=config.FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{ruta:path}", include_in_schema=False)
    def spa(ruta: str):
        if ruta.startswith("api/"):
            raise HTTPException(404, "No encontrado")
        archivo = (config.FRONTEND_DIST / ruta).resolve()
        if ruta and archivo.is_file() and config.FRONTEND_DIST.resolve() in archivo.parents:
            sin_cache = ruta in ("sw.js", "manifest.webmanifest") or ruta.startswith("workbox-")
            return FileResponse(archivo, headers={"Cache-Control": "no-cache"} if sin_cache else None)
        return FileResponse(config.FRONTEND_DIST / "index.html", headers={"Cache-Control": "no-cache"})
