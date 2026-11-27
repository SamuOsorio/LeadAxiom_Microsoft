"""Pruebas de los criterios de aceptación del spec (backend)."""
import uuid
from datetime import datetime, timedelta, timezone

from app import db, worker
from app.estado import conexion
from app.seed import IDS
from conftest import Cliente, op

MIRADOR, PALMA, NARANJOS = IDS["f-mirador"], IDS["f-palma"], IDS["f-naranjos"]
LOTE_SEMILLA = IDS["lote-1"]
AHORA = "2026-11-27T15:00:00+00:00"


def entrega(finca=MIRADOR, peso_g=100_000, eid=None):
    return op("entrega.crear", {"id": eid or str(uuid.uuid4()), "finca_id": finca, "peso_g": peso_g,
                                "humedad": 11.5, "recibido_en": AHORA})


def lote(componentes, lid=None):
    lid = lid or str(uuid.uuid4())
    return op("lote.crear", {"id": lid, "codigo": f"LX-T-{lid[:6]}", "creado_en": AHORA,
                             "componentes": [{"entrega_id": e, "peso_g": g} for e, g in componentes]})


def correr_trabajos():
    while worker.ejecutar_uno(conexion()):
        pass


def test_sesion_y_csrf(app_limpia):
    from fastapi.testclient import TestClient
    c = TestClient(app_limpia)
    with c:
        assert c.post("/api/sync", json={"operaciones": []}).status_code == 401
        c.post("/api/sesion", json={"usuario": "hernan", "pin": "2468"})
        r = c.post("/api/sync", json={"operaciones": []}, headers={"x-leadaxiom-dispositivo": "x"})
        assert r.status_code == 403
        assert c.post("/api/sesion", json={"usuario": "hernan", "pin": "0000"}).status_code == 401


def test_reintento_tras_corte_devuelve_misma_confirmacion(hernan):
    o = entrega()
    [r1] = hernan.ops(o)
    [r2] = hernan.ops(o)  # la respuesta anterior "se perdió" y el cliente reintenta
    assert r1["estado"] == r2["estado"] == "aceptada"
    assert r2["repetida"] and r1["confirmado_en"] == r2["confirmado_en"]
    n = conexion().execute("SELECT COUNT(*) FROM entregas WHERE id = ?", (o["payload"]["id"],)).fetchone()[0]
    assert n == 1


def test_uuid_reutilizado_con_otro_contenido(hernan):
    o = entrega(peso_g=50_000)
    hernan.ops(o)
    otro = dict(o, payload=dict(o["payload"], peso_g=90_000))
    [r] = hernan.ops(otro)
    assert r["estado"] == "conflicto_contenido"
    peso = conexion().execute("SELECT peso_g FROM entregas WHERE id = ?", (o["payload"]["id"],)).fetchone()[0]
    assert peso == 50_000


def test_mezcla_que_excede_saldo_falla_completa(hernan):
    a, b = entrega(peso_g=40_000), entrega(peso_g=30_000)
    hernan.ops(a, b)
    [r] = hernan.ops(lote([(a["payload"]["id"], 40_000), (b["payload"]["id"], 31_000)]))
    assert r["estado"] == "conflicto_saldo"
    assert r["detalle"]["saldo_g"] == 30_000
    assert conexion().execute("SELECT COUNT(*) FROM componentes WHERE entrega_id = ?",
                              (a["payload"]["id"],)).fetchone()[0] == 0


def test_saldo_70_de_100_y_segundo_dispositivo_denegado(app_limpia, hernan):
    e = entrega(peso_g=100_000)
    hernan.ops(e)
    eid = e["payload"]["id"]
    assert hernan.ops(lote([(eid, 70_000)]))[0]["estado"] == "aceptada"
    [r] = hernan.ops(lote([(eid, 70_000)]))
    assert r["estado"] == "conflicto_saldo" and r["detalle"]["saldo_g"] == 30_000
    otro = Cliente(app_limpia, "hernan", "2468", "celular-prestado")
    [r] = otro.ops(lote([(eid, 10_000)]))
    assert r["estado"] == "denegada"
    [r] = otro.ops(entrega())
    assert r["estado"] == "denegada"


def test_division_60_40_conserva_origen_y_saldo_cero(hernan):
    e = entrega(peso_g=100_000)
    hernan.ops(e)
    eid = e["payload"]["id"]
    l1, l2 = lote([(eid, 60_000)]), lote([(eid, 40_000)])
    assert [r["estado"] for r in hernan.ops(l1, l2)] == ["aceptada", "aceptada"]
    det = hernan.get(f"/api/entregas/{eid}").json()
    assert det["saldo_g"] == 0
    assert sorted(a["peso_g"] for a in det["asignaciones"]) == [40_000, 60_000]


def test_dependencia_pendiente_y_luego_aceptada(hernan):
    pid, fid = str(uuid.uuid4()), str(uuid.uuid4())
    e = entrega(finca=fid)
    [r] = hernan.ops(e)
    assert r["estado"] == "dependencia_pendiente"
    f = op("finca.crear", {"productor": {"id": pid, "nombre": "Productor nuevo"},
                           "finca": {"id": fid, "nombre": "La Nueva", "municipio": "Piendamó",
                                     "departamento": "Cauca"}})
    assert [r["estado"] for r in hernan.ops(f, e)] == ["aceptada", "aceptada"]


def test_laura_ve_pendientes_y_otra_exportadora_no(laura, mateo):
    lotes = laura.get("/api/lotes").json()
    assert [l["id"] for l in lotes] == [LOTE_SEMILLA]
    d = laura.get(f"/api/lotes/{LOTE_SEMILLA}").json()
    assert d["total_g"] == 225_000
    codigos = {p["codigo"] for p in d["pendientes"] if p["finca_id"] == NARANJOS}
    assert "catastro_pendiente" in codigos and "parcela_sin_confirmar" in codigos
    # Número predial omitido por alcance
    rosa = next(f for f in d["fincas"] if f["finca"]["id"] == NARANJOS)
    assert rosa["referencia"]["codigo"] is None and rosa["referencia"]["oculto"]
    entrega_rosa = next(c["entrega"]["id"] for c in d["componentes"] if c["finca_id"] == NARANJOS)
    assert laura.get(f"/api/entregas/{entrega_rosa}").status_code == 200
    assert laura.get(f"/api/fincas/{NARANJOS}").status_code == 200
    # Otra organización: nada por ID directo
    assert mateo.get("/api/lotes").json() == []
    for ruta in (f"/api/lotes/{LOTE_SEMILLA}", f"/api/lotes/{LOTE_SEMILLA}/expediente",
                 f"/api/lotes/{LOTE_SEMILLA}/pendientes", f"/api/fincas/{NARANJOS}", f"/api/entregas/{entrega_rosa}"):
        assert mateo.get(ruta).status_code == 404, ruta
    # Laura no puede escribir inventario
    assert laura.ops(entrega())[0]["estado"] == "denegada"


def test_expediente_pdf(laura):
    r = laura.get(f"/api/lotes/{LOTE_SEMILLA}/expediente")
    assert r.status_code == 200 and r.content.startswith(b"%PDF")


def test_catastro_parcela_y_evaluacion(diana, hernan):
    correr_trabajos()
    f = diana.get(f"/api/fincas/{NARANJOS}").json()
    assert f["referencia"]["estado_busqueda"] == "encontrado"
    assert f["lindero"]["estado_revision"] == "propuesta"
    assert {p["codigo"] for p in f["pendientes"]} == {"lindero_por_confirmar"}
    # La parcela nunca se evalúa con solo el lindero
    n = conexion().execute("SELECT COUNT(*) FROM evaluaciones WHERE finca_id = ?", (NARANJOS,)).fetchone()[0]
    assert n == 0
    parcela = {"type": "Polygon", "coordinates": [[[-75.9050, 2.4148], [-75.9042, 2.4146], [-75.9040, 2.4153],
                                                    [-75.9048, 2.4156], [-75.9050, 2.4148]]]}
    gid = str(uuid.uuid4())
    [r] = diana.ops(op("geometria.crear", {"id": gid, "finca_id": NARANJOS, "tipo": "parcela_produccion",
                                           "fuente": "mapa", "geojson": parcela}))
    assert r["estado"] == "aceptada" and r["resultado"]["estado_revision"] == "confirmada"
    correr_trabajos()
    f = diana.get(f"/api/fincas/{NARANJOS}").json()
    assert f["evaluacion"]["geometria_id"] == gid and f["evaluacion"]["simulacion"] is True
    assert "evaluacion_simulada" in {p["codigo"] for p in f["pendientes"]}
    # Nueva versión: la evaluación anterior pasa a histórica y la nueva queda pendiente
    gid2 = str(uuid.uuid4())
    diana.ops(op("geometria.crear", {"id": gid2, "finca_id": NARANJOS, "tipo": "parcela_produccion",
                                     "fuente": "gps", "geojson": parcela}))
    f = diana.get(f"/api/fincas/{NARANJOS}").json()
    assert f["parcela"]["version"] == 2 and f["evaluacion"] is None
    assert f["evaluaciones_historicas"][0]["geometria_version"] == 1
    assert "evaluacion_pendiente" in {p["codigo"] for p in f["pendientes"]}


def test_trabajo_interrumpido_se_recupera_sin_duplicar(diana):
    correr_trabajos()
    parcela = {"type": "Polygon", "coordinates": [[[-75.9050, 2.4148], [-75.9042, 2.4146], [-75.9040, 2.4153],
                                                    [-75.9050, 2.4148]]]}
    gid = str(uuid.uuid4())
    diana.ops(op("geometria.crear", {"id": gid, "finca_id": NARANJOS, "fuente": "mapa", "geojson": parcela}))
    conn = conexion()
    t = worker.tomar_trabajo(conn)  # el proceso "muere" después de tomarlo
    assert t and t["tipo"] == "ambiental"
    vencido = (datetime.now(timezone.utc) - timedelta(seconds=5)).isoformat(timespec="seconds")
    with db.escritura(conn):
        conn.execute("UPDATE trabajos SET bloqueado_hasta = ? WHERE id = ?", (vencido, t["id"]))
    worker.procesar_ambiental(conn, t)  # una ejecución tardía del proceso anterior termina
    correr_trabajos()                   # el reinicio retoma el trabajo vencido
    n = conn.execute("SELECT COUNT(*) FROM evaluaciones WHERE geometria_id = ?", (gid,)).fetchone()[0]
    assert n == 1


def test_npn_con_cero_inicial_se_conserva(diana):
    npn = "053680003000000040021000000000"
    fid, rid = str(uuid.uuid4()), str(uuid.uuid4())
    [r] = diana.ops(op("finca.crear", {
        "productor": {"id": str(uuid.uuid4()), "nombre": "Prueba Jericó"},
        "finca": {"id": fid, "nombre": "La Cumbre", "municipio": "Jericó", "departamento": "Antioquia"},
        "referencia": {"id": rid, "codigo": npn, "tipo_identificador": "npn"}}))
    assert r["estado"] == "aceptada"
    assert conexion().execute("SELECT codigo FROM referencias_prediales WHERE id = ?", (rid,)).fetchone()[0] == npn
    correr_trabajos()
    f = diana.get(f"/api/fincas/{fid}").json()
    assert f["referencia"]["codigo"] == npn and f["lindero"] is not None
    # Formato inválido: la finca se registra igual y queda el pendiente visible
    fid2 = str(uuid.uuid4())
    [r] = diana.ops(op("finca.crear", {
        "productor": {"id": str(uuid.uuid4()), "nombre": "Otro"},
        "finca": {"id": fid2, "nombre": "Sin formato", "municipio": "Jericó", "departamento": "Antioquia"},
        "referencia": {"id": str(uuid.uuid4()), "codigo": "12345", "tipo_identificador": "npn"}}))
    assert r["estado"] == "aceptada" and r["resultado"]["referencia"]["estado_busqueda"] == "error"
    f = diana.get(f"/api/fincas/{fid2}").json()
    assert "catastro_error" in {p["codigo"] for p in f["pendientes"]}


def test_compartir_lote_nuevo_con_laura(hernan, laura):
    e = entrega(finca=PALMA, peso_g=20_000)
    l = lote([(e["payload"]["id"], 20_000)])
    lid = l["payload"]["id"]
    hernan.ops(e, l)
    assert laura.get(f"/api/lotes/{lid}").status_code == 404
    org_expo = IDS["org-expo"]
    [r] = hernan.ops(op("lote.compartir", {"id": str(uuid.uuid4()), "lote_id": lid, "organizacion_id": org_expo}))
    assert r["estado"] == "aceptada"
    assert laura.get(f"/api/lotes/{lid}").json()["semaforo"] == "verde"


def test_cambios_por_cursor(hernan):
    c = hernan.get("/api/changes?cursor=0").json()
    assert len(c["cambios"]["fincas"]) == 3 and c["acopio"]["dispositivo_autorizado"] == "bascula-1"
    e = entrega()
    hernan.ops(e)
    c2 = hernan.get(f"/api/changes?cursor={c['cursor']}").json()
    assert [x["id"] for x in c2["cambios"]["entregas"]] == [e["payload"]["id"]]
    assert c2["cambios"]["fincas"] == []
