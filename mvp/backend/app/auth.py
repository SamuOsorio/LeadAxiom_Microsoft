"""Sesión de demostración y permisos por organización."""
from __future__ import annotations

import hashlib
import hmac
import os
from dataclasses import dataclass

from fastapi import Depends, HTTPException, Request

from . import config
from .estado import conexion


def hash_pin(pin: str, sal: bytes | None = None) -> str:
    sal = sal or os.urandom(16)
    h = hashlib.pbkdf2_hmac("sha256", pin.encode(), sal, 120_000)
    return f"{sal.hex()}${h.hex()}"


def verificar_pin(pin: str, guardado: str) -> bool:
    sal_hex, h_hex = guardado.split("$", 1)
    calc = hashlib.pbkdf2_hmac("sha256", pin.encode(), bytes.fromhex(sal_hex), 120_000)
    return hmac.compare_digest(calc.hex(), h_hex)


@dataclass(frozen=True)
class Usuario:
    id: str
    usuario: str
    nombre: str
    rol: str
    organizacion_id: str
    organizacion_nombre: str
    organizacion_tipo: str
    acopio_id: str | None

    @property
    def es_campo(self) -> bool:
        return self.rol in ("operador", "tecnico") and self.organizacion_tipo == "cooperativa"

    def publico(self) -> dict:
        return {
            "id": self.id, "usuario": self.usuario, "nombre": self.nombre, "rol": self.rol,
            "organizacion": {"id": self.organizacion_id, "nombre": self.organizacion_nombre,
                             "tipo": self.organizacion_tipo},
            "acopio_id": self.acopio_id,
        }


def cargar_usuario(uid: str) -> Usuario | None:
    conn = conexion()
    r = conn.execute(
        """SELECT u.id, u.usuario, u.nombre, u.rol, o.id AS oid, o.nombre AS onombre, o.tipo AS otipo,
                  (SELECT a.id FROM acopios a WHERE a.organizacion_id = o.id LIMIT 1) AS acopio_id
           FROM usuarios u JOIN organizaciones o ON o.id = u.organizacion_id WHERE u.id = ?""",
        (uid,),
    ).fetchone()
    if not r:
        return None
    return Usuario(r["id"], r["usuario"], r["nombre"], r["rol"], r["oid"], r["onombre"], r["otipo"], r["acopio_id"])


def usuario_actual(request: Request) -> Usuario:
    uid = request.session.get("uid")
    u = cargar_usuario(uid) if uid else None
    if not u:
        raise HTTPException(401, "Sesión vencida o inexistente")
    return u


def exigir_csrf(request: Request) -> None:
    if request.headers.get(config.CABECERA_CSRF) != "1":
        raise HTTPException(403, "Falta la cabecera de protección CSRF")


def usuario_escritura(request: Request, u: Usuario = Depends(usuario_actual)) -> Usuario:
    exigir_csrf(request)
    return u


def exigir_campo(u: Usuario = Depends(usuario_actual)) -> Usuario:
    if not u.es_campo:
        raise HTTPException(403, "Solo personal del acopio o técnicos")
    return u


# --- Alcance de lectura ---------------------------------------------------

def puede_ver_lote(u: Usuario, lote_id: str) -> bool:
    conn = conexion()
    if u.es_campo:
        r = conn.execute("SELECT 1 FROM lotes WHERE id = ? AND acopio_id = ?", (lote_id, u.acopio_id)).fetchone()
        return r is not None
    r = conn.execute(
        "SELECT 1 FROM accesos_compartidos WHERE lote_id = ? AND organizacion_id = ?",
        (lote_id, u.organizacion_id),
    ).fetchone()
    return r is not None


def puede_ver_finca(u: Usuario, finca_id: str) -> bool:
    conn = conexion()
    if u.es_campo:
        r = conn.execute("SELECT 1 FROM fincas WHERE id = ? AND acopio_id = ?", (finca_id, u.acopio_id)).fetchone()
        return r is not None
    r = conn.execute(
        """SELECT 1 FROM componentes c JOIN entregas e ON e.id = c.entrega_id
           JOIN accesos_compartidos a ON a.lote_id = c.lote_id
           WHERE e.finca_id = ? AND a.organizacion_id = ? LIMIT 1""",
        (finca_id, u.organizacion_id),
    ).fetchone()
    return r is not None


def puede_ver_entrega(u: Usuario, entrega_id: str) -> bool:
    conn = conexion()
    if u.es_campo:
        r = conn.execute("SELECT 1 FROM entregas WHERE id = ? AND acopio_id = ?", (entrega_id, u.acopio_id)).fetchone()
        return r is not None
    r = conn.execute(
        """SELECT 1 FROM componentes c JOIN accesos_compartidos a ON a.lote_id = c.lote_id
           WHERE c.entrega_id = ? AND a.organizacion_id = ? LIMIT 1""",
        (entrega_id, u.organizacion_id),
    ).fetchone()
    return r is not None


def no_encontrado() -> HTTPException:
    # Misma respuesta para "no existe" y "no autorizado": no revela existencia.
    return HTTPException(404, "No existe o no tienes acceso")
