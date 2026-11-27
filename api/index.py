"""Punto de entrada de Vercel: expone la API FastAPI del MVP como función Python.

La PWA la sirve Vercel como estático (ver vercel.json); aquí solo vive /api/*.
SQLite queda en /tmp: cada arranque en frío vuelve al escenario de demostración.
"""
import os
import sys
from pathlib import Path

os.environ.setdefault("LEADAXIOM_VAR", "/tmp/leadaxiom")
os.environ.setdefault("LEADAXIOM_COOKIE_SEGURA", "1")
os.environ.setdefault("LEADAXIOM_PAUSA_SIM", "1")
os.environ.setdefault("LEADAXIOM_FRONTEND", "/tmp/leadaxiom/sin-pwa")
# El hilo de trabajos se arranca aquí una sola vez (el lifespan ASGI puede no ejecutarse).
os.environ["LEADAXIOM_WORKER_EN_API"] = "0"

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "mvp" / "backend"))

from app import db, seed, worker  # noqa: E402
from app.estado import conexion  # noqa: E402
from app.main import app  # noqa: E402,F401

_conn = conexion()
db.inicializar(_conn)
seed.sembrar(_conn)
worker.iniciar_hilo()
