"""Configuración por variables de entorno."""
from __future__ import annotations

import os
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
REPO = BASE.parent.parent

VAR = Path(os.environ.get("LEADAXIOM_VAR", BASE / "var"))
DB_PATH = Path(os.environ.get("LEADAXIOM_DB", VAR / "leadaxiom.db"))
ARCHIVOS = Path(os.environ.get("LEADAXIOM_ARCHIVOS", VAR / "archivos"))
FRONTEND_DIST = Path(os.environ.get("LEADAXIOM_FRONTEND", BASE.parent / "frontend" / "dist"))

SECRET = os.environ.get("LEADAXIOM_SECRET", "solo-desarrollo-cambiar-en-produccion")
COOKIE_SEGURA = os.environ.get("LEADAXIOM_COOKIE_SEGURA", "0") == "1"

# "simulado" (por defecto) o "prototipo" (ejecuta prototipos/semaforo_satelital/semaforo.py)
MODO_SATELITE = os.environ.get("LEADAXIOM_SATELITE", "simulado")
SCRIPT_SEMAFORO = REPO / "prototipos" / "semaforo_satelital" / "semaforo.py"

# El proceso de trabajos corre como hilo de la API salvo que se desactive
WORKER_EN_API = os.environ.get("LEADAXIOM_WORKER_EN_API", "1") == "1"
ARRIENDO_SEG = int(os.environ.get("LEADAXIOM_ARRIENDO_SEG", "600"))
PAUSA_SIMULACION_SEG = float(os.environ.get("LEADAXIOM_PAUSA_SIM", "4"))

EXTRACTO_CATASTRO = BASE / "data" / "extracto_catastro_demo.geojson"

CABECERA_CSRF = "x-leadaxiom-csrf"
CABECERA_DISPOSITIVO = "x-leadaxiom-dispositivo"
