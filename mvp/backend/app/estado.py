"""Conexión SQLite por hilo (se reabre si cambia la ruta, útil en pruebas)."""
from __future__ import annotations

import sqlite3
import threading

from . import config, db

_local = threading.local()


def conexion() -> sqlite3.Connection:
    conn = getattr(_local, "conn", None)
    if conn is None or getattr(_local, "ruta", None) != str(config.DB_PATH):
        if conn is not None:
            conn.close()
        conn = db.conectar()
        _local.conn = conn
        _local.ruta = str(config.DB_PATH)
    return conn
