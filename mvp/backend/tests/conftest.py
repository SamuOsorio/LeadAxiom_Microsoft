import os
import uuid

os.environ.setdefault("LEADAXIOM_WORKER_EN_API", "0")
os.environ.setdefault("LEADAXIOM_PAUSA_SIM", "0")
os.environ.setdefault("LEADAXIOM_SATELITE", "simulado")

import pytest
from fastapi.testclient import TestClient

from app import config


@pytest.fixture
def app_limpia(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "DB_PATH", tmp_path / "prueba.db")
    monkeypatch.setattr(config, "ARCHIVOS", tmp_path / "archivos")
    from app.main import app
    return app


class Cliente:
    """Cliente con sesión, cabecera CSRF y dispositivo."""

    def __init__(self, app, usuario: str, pin: str, dispositivo: str | None = None):
        self.c = TestClient(app)
        self.c.__enter__()
        self.disp = dispositivo or f"disp-{usuario}"
        r = self.c.post("/api/sesion", json={"usuario": usuario, "pin": pin})
        assert r.status_code == 200, r.text
        self.c.headers.update({"x-leadaxiom-csrf": "1", "x-leadaxiom-dispositivo": self.disp})

    def get(self, *a, **k):
        return self.c.get(*a, **k)

    def post(self, *a, **k):
        return self.c.post(*a, **k)

    def ops(self, *operaciones):
        r = self.c.post("/api/sync", json={"operaciones": list(operaciones)})
        assert r.status_code == 200, r.text
        return r.json()["resultados"]


def op(tipo: str, payload: dict, op_id: str | None = None) -> dict:
    return {"id": op_id or str(uuid.uuid4()), "tipo": tipo, "version_esquema": 1, "payload": payload}


@pytest.fixture
def hernan(app_limpia):
    c = Cliente(app_limpia, "hernan", "2468", "bascula-1")
    assert c.post("/api/acopio/dispositivo").status_code == 200
    return c


@pytest.fixture
def laura(app_limpia):
    return Cliente(app_limpia, "laura", "1111")


@pytest.fixture
def mateo(app_limpia):
    return Cliente(app_limpia, "mateo", "9999")


@pytest.fixture
def diana(app_limpia):
    return Cliente(app_limpia, "diana", "1357", "tablet-tecnico")
