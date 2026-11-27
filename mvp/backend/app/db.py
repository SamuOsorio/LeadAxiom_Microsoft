"""SQLite: conexión, esquema y utilidades de transacción."""
from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Iterator

from . import config

ESQUEMA = """
CREATE TABLE IF NOT EXISTS contador (nombre TEXT PRIMARY KEY, valor INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS organizaciones (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('cooperativa','exportadora'))
);

CREATE TABLE IF NOT EXISTS usuarios (
  id TEXT PRIMARY KEY,
  usuario TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  pin_hash TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol IN ('operador','tecnico','revisor')),
  organizacion_id TEXT NOT NULL REFERENCES organizaciones(id)
);

CREATE TABLE IF NOT EXISTS acopios (
  id TEXT PRIMARY KEY,
  organizacion_id TEXT NOT NULL REFERENCES organizaciones(id),
  nombre TEXT NOT NULL,
  municipio TEXT NOT NULL,
  dispositivo_autorizado TEXT,
  ultima_sincronizacion TEXT,
  seq INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS productores (
  id TEXT PRIMARY KEY,
  acopio_id TEXT NOT NULL REFERENCES acopios(id),
  nombre TEXT NOT NULL,
  documento TEXT,
  creado_por TEXT NOT NULL,
  creado_en TEXT NOT NULL,
  seq INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS fincas (
  id TEXT PRIMARY KEY,
  productor_id TEXT NOT NULL REFERENCES productores(id),
  acopio_id TEXT NOT NULL REFERENCES acopios(id),
  nombre TEXT NOT NULL,
  municipio TEXT NOT NULL,
  departamento TEXT NOT NULL,
  vereda TEXT,
  hectareas_declaradas REAL,
  punto_lat REAL,
  punto_lon REAL,
  creado_por TEXT NOT NULL,
  creado_en TEXT NOT NULL,
  seq INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS referencias_prediales (
  id TEXT PRIMARY KEY,
  finca_id TEXT NOT NULL REFERENCES fincas(id),
  municipio TEXT NOT NULL,
  codigo TEXT,
  tipo_identificador TEXT NOT NULL CHECK (tipo_identificador IN ('npn','anterior','sin_numero')),
  gestor TEXT,
  estado_busqueda TEXT NOT NULL CHECK (estado_busqueda IN
    ('pendiente','encontrado','sin_coincidencia','ambiguo','error','no_aplica')),
  procedencia TEXT,
  detalle TEXT,
  actualizado_en TEXT NOT NULL,
  seq INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS geometrias (
  id TEXT PRIMARY KEY,
  finca_id TEXT NOT NULL REFERENCES fincas(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('lindero_catastral','parcela_produccion')),
  referencia_predial_id TEXT REFERENCES referencias_prediales(id),
  version INTEGER NOT NULL,
  geojson TEXT NOT NULL,
  area_ha REAL NOT NULL,
  fuente TEXT NOT NULL,
  procedencia TEXT,
  vigente INTEGER NOT NULL DEFAULT 1,
  estado_revision TEXT NOT NULL CHECK (estado_revision IN
    ('propuesta','confirmada','requiere_revision','historica')),
  creado_por TEXT NOT NULL,
  creado_en TEXT NOT NULL,
  seq INTEGER NOT NULL,
  UNIQUE (finca_id, tipo, version)
);

CREATE TABLE IF NOT EXISTS entregas (
  id TEXT PRIMARY KEY,
  acopio_id TEXT NOT NULL REFERENCES acopios(id),
  finca_id TEXT NOT NULL REFERENCES fincas(id),
  parcela_id TEXT REFERENCES geometrias(id),
  peso_g INTEGER NOT NULL CHECK (peso_g > 0),
  humedad REAL,
  factor_rendimiento REAL,
  recibido_en TEXT NOT NULL,
  actor TEXT NOT NULL,
  dispositivo TEXT NOT NULL,
  seq INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS lotes (
  id TEXT PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  acopio_id TEXT NOT NULL REFERENCES acopios(id),
  creado_en TEXT NOT NULL,
  actor TEXT NOT NULL,
  dispositivo TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('consolidado','despachado')),
  despachado_en TEXT,
  destino TEXT,
  seq INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS componentes (
  lote_id TEXT NOT NULL REFERENCES lotes(id),
  entrega_id TEXT NOT NULL REFERENCES entregas(id),
  peso_g INTEGER NOT NULL CHECK (peso_g > 0),
  PRIMARY KEY (lote_id, entrega_id)
);

CREATE TABLE IF NOT EXISTS accesos_compartidos (
  id TEXT PRIMARY KEY,
  lote_id TEXT NOT NULL REFERENCES lotes(id),
  organizacion_id TEXT NOT NULL REFERENCES organizaciones(id),
  alcance TEXT NOT NULL,
  autorizado_por TEXT NOT NULL,
  autorizado_en TEXT NOT NULL,
  seq INTEGER NOT NULL,
  UNIQUE (lote_id, organizacion_id)
);

CREATE TABLE IF NOT EXISTS sync_ops (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  dispositivo TEXT NOT NULL,
  tipo TEXT NOT NULL,
  version_esquema INTEGER NOT NULL,
  hash TEXT NOT NULL,
  payload TEXT NOT NULL,
  respuesta TEXT NOT NULL,
  recibido_en TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS evaluaciones (
  id TEXT PRIMARY KEY,
  finca_id TEXT NOT NULL REFERENCES fincas(id),
  geometria_id TEXT NOT NULL REFERENCES geometrias(id),
  geometria_version INTEGER NOT NULL,
  periodo_inicio TEXT NOT NULL,
  periodo_fin TEXT NOT NULL,
  metodo TEXT NOT NULL,
  fuentes TEXT NOT NULL,
  resultado TEXT NOT NULL CHECK (resultado IN ('verde','amarillo','rojo','gris')),
  razones TEXT NOT NULL,
  evidencia TEXT,
  procedencia TEXT NOT NULL,
  simulacion INTEGER NOT NULL DEFAULT 0,
  vigente INTEGER NOT NULL DEFAULT 1,
  creado_en TEXT NOT NULL,
  seq INTEGER NOT NULL,
  UNIQUE (geometria_id, periodo_inicio, metodo)
);

CREATE TABLE IF NOT EXISTS trabajos (
  id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('catastro','ambiental')),
  clave TEXT NOT NULL UNIQUE,
  ref_id TEXT NOT NULL,
  finca_id TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('pendiente','procesando','terminado','error')),
  intentos INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  proxima_ejecucion TEXT NOT NULL,
  bloqueado_hasta TEXT,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  seq INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS revisiones (
  id TEXT PRIMARY KEY,
  objeto_tipo TEXT NOT NULL,
  objeto_id TEXT NOT NULL,
  responsable TEXT NOT NULL,
  decision TEXT NOT NULL,
  observaciones TEXT,
  fecha TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_entregas_finca ON entregas(finca_id);
CREATE INDEX IF NOT EXISTS ix_componentes_entrega ON componentes(entrega_id);
CREATE INDEX IF NOT EXISTS ix_geom_finca ON geometrias(finca_id, tipo, vigente);
CREATE INDEX IF NOT EXISTS ix_eval_geom ON evaluaciones(geometria_id, vigente);
CREATE INDEX IF NOT EXISTS ix_trabajos_estado ON trabajos(estado, proxima_ejecucion);
"""


def ahora() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def conectar() -> sqlite3.Connection:
    config.DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(config.DB_PATH, timeout=15, isolation_level=None, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    conn.execute("PRAGMA synchronous = FULL")
    conn.execute("PRAGMA busy_timeout = 15000")
    return conn


def inicializar(conn: sqlite3.Connection) -> None:
    conn.executescript(ESQUEMA)
    conn.execute("INSERT OR IGNORE INTO contador(nombre, valor) VALUES ('seq', 0)")


@contextmanager
def escritura(conn: sqlite3.Connection) -> Iterator[sqlite3.Connection]:
    """Transacción de escritura corta (BEGIN IMMEDIATE toma el candado al inicio)."""
    conn.execute("BEGIN IMMEDIATE")
    try:
        yield conn
    except BaseException:
        conn.execute("ROLLBACK")
        raise
    else:
        conn.execute("COMMIT")


def siguiente_seq(conn: sqlite3.Connection) -> int:
    conn.execute("UPDATE contador SET valor = valor + 1 WHERE nombre = 'seq'")
    return conn.execute("SELECT valor FROM contador WHERE nombre = 'seq'").fetchone()[0]


def fila(r: sqlite3.Row | None) -> dict[str, Any] | None:
    return dict(r) if r is not None else None


def filas(rs) -> list[dict[str, Any]]:
    return [dict(r) for r in rs]


def a_json(v: Any) -> str:
    return json.dumps(v, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
