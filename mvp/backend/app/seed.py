"""Escenario de demostración: un acopio, tres fincas, entregas y un lote compartido.

Datos sintéticos. Las parcelas de El Mirador y La Palma son lotes de café de
OpenStreetMap (ODbL) y sus evaluaciones son las corridas reales del prototipo
del semáforo del 2026-11-27 (prototipos/semaforo_satelital/README.md).

Uso: python -m app.seed [--reset]
"""
from __future__ import annotations

import json
import sys
import uuid

from . import config, db, geo
from .auth import hash_pin
from .sync import METODO_AMBIENTAL, PERIODO_INICIO, crear_trabajo

NS = uuid.UUID("6f1d8c1e-5b6a-4f3e-9d61-1c0ffee00000")


def uid(nombre: str) -> str:
    return str(uuid.uuid5(NS, nombre))


IDS = {k: uid(k) for k in [
    "org-coop", "org-expo", "org-otra", "acopio", "u-hernan", "u-diana", "u-laura", "u-mateo",
    "p-julian", "p-maria", "p-rosa", "f-mirador", "f-palma", "f-naranjos",
    "r-mirador", "r-palma", "r-naranjos", "g-mirador", "g-palma", "ev-mirador", "ev-palma",
    "e-a1", "e-a2", "e-b1", "e-c1", "lote-1", "acceso-1",
]}

USUARIOS_DEMO = [
    ("u-hernan", "hernan", "Hernán Muñoz", "2468", "operador", "org-coop"),
    ("u-diana", "diana", "Diana Ortiz", "1357", "tecnico", "org-coop"),
    ("u-laura", "laura", "Laura Restrepo", "1111", "revisor", "org-expo"),
    ("u-mateo", "mateo", "Mateo Quintero", "9999", "revisor", "org-otra"),
]

EJEMPLOS = config.REPO / "prototipos" / "semaforo_satelital" / "ejemplos"


def _osm(nombre: str) -> dict:
    return geo.normalizar(json.loads((EJEMPLOS / nombre).read_text()))


def sembrar(conn) -> bool:
    if conn.execute("SELECT 1 FROM organizaciones LIMIT 1").fetchone():
        return False
    I = IDS
    s = lambda: db.siguiente_seq(conn)  # noqa: E731
    with db.escritura(conn):
        conn.executemany("INSERT INTO organizaciones VALUES (?,?,?)", [
            (I["org-coop"], "Cooperativa Cafetera La Ladera (demo)", "cooperativa"),
            (I["org-expo"], "Exportadora Café del Pacífico (demo)", "exportadora"),
            (I["org-otra"], "Exportadora Altamar (demo)", "exportadora"),
        ])
        for key, usuario, nombre, pin, rol, org in USUARIOS_DEMO:
            conn.execute("INSERT INTO usuarios VALUES (?,?,?,?,?,?)",
                         (I[key], usuario, nombre, hash_pin(pin), rol, I[org]))
        conn.execute("INSERT INTO acopios VALUES (?,?,?,?,?,?,?)",
                     (I["acopio"], I["org-coop"], "Acopio Piendamó", "Piendamó, Cauca", None,
                      "2026-11-26T17:40:00+00:00", s()))

        prods = [("p-julian", "Julián Andrés Ramos"), ("p-maria", "María Fernanda Ijají"),
                 ("p-rosa", "Rosa Elvira Cuéllar")]
        for key, nombre in prods:
            conn.execute("INSERT INTO productores VALUES (?,?,?,?,?,?,?)",
                         (I[key], I["acopio"], nombre, None, I["u-diana"], "2026-11-20T14:00:00+00:00", s()))

        fincas = [
            ("f-mirador", "p-julian", "El Mirador", "Santander de Quilichao", "Cauca", "Mondomo", 1.3, 2.9622, -76.4336),
            ("f-palma", "p-maria", "La Palma", "El Tambo", "Cauca", "Cuatro Esquinas", 1.8, 2.4149, -76.7756),
            ("f-naranjos", "p-rosa", "Los Naranjos", "La Plata", "Huila", "San Vicente", 1.4, 2.4152, -75.9045),
        ]
        for key, prod, nombre, mun, dep, vereda, ha, lat, lon in fincas:
            conn.execute("INSERT INTO fincas VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                         (I[key], I[prod], I["acopio"], nombre, mun, dep, vereda, ha, lat, lon, I["u-diana"],
                          "2026-11-20T14:05:00+00:00", s()))

        conn.execute("INSERT INTO referencias_prediales VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                     (I["r-mirador"], I["f-mirador"], "Santander de Quilichao", "196980001000000030017000000000",
                      "npn", "IGAC (demo)", "encontrado",
                      "Registro sintético de demostración; el área cafetera se tomó de OpenStreetMap.", None,
                      "2026-11-20T14:05:00+00:00", s()))
        conn.execute("INSERT INTO referencias_prediales VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                     (I["r-palma"], I["f-palma"], "El Tambo", None, "sin_numero", None, "no_aplica", None,
                      "poseedora sin predio a su nombre: ruta asistida con GPS", "2026-11-20T14:05:00+00:00", s()))
        conn.execute("INSERT INTO referencias_prediales VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                     (I["r-naranjos"], I["f-naranjos"], "La Plata", "413960001000000120045000000000", "npn",
                      None, "pendiente", None, None, "2026-11-26T15:00:00+00:00", s()))
        crear_trabajo(conn, "catastro", f"catastro:{I['r-naranjos']}", I["r-naranjos"], I["f-naranjos"])

        parcelas = [
            ("g-mirador", "f-mirador", "osm_cauca_531588819.geojson", 531588819),
            ("g-palma", "f-palma", "osm_narino_1303921373.geojson", 1303921373),
        ]
        for key, finca, archivo, way in parcelas:
            g = _osm(archivo)
            conn.execute("INSERT INTO geometrias VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                         (I[key], I[finca], "parcela_produccion", None, 1, db.a_json(g), geo.area_ha(g), "importado",
                          f"Lote de café de OpenStreetMap (way {way}, ODbL © colaboradores de OpenStreetMap) "
                          "usado como parcela de demostración", 1, "confirmada", I["u-diana"],
                          "2026-11-20T14:10:00+00:00", s()))
            crear_trabajo(conn, "ambiental", f"ambiental:{I[key]}:{PERIODO_INICIO}:{METODO_AMBIENTAL}",
                          I[key], I[finca])
            conn.execute("UPDATE trabajos SET estado = 'terminado', intentos = 1 WHERE ref_id = ?", (I[key],))

        fuentes = ["JRC Global Forest Cover 2020 v4", "ESA WorldCover 2020", "Esri/IO LULC anual",
                   "Sentinel-2 L2A (NDVI)", "GFW integrated alerts (GLAD-L, GLAD-S2, RADD)"]
        evals = [
            ("ev-mirador", "f-mirador", "g-mirador", 531588819, 1.3, "0,77 → 0,80"),
            ("ev-palma", "f-palma", "g-palma", 1303921373, 1.8, "0,86 → 0,79"),
        ]
        for key, finca, geom, way, ha, ndvi in evals:
            razones = [
                "JRC 2020: 0 ha de bosque en la parcela → verde por línea base",
                "Informativo: WorldCover 2020 clasifica ~100 % como árboles (café con sombrío); no cambia el color",
                f"NDVI medio 2020 → últimos 12 meses: {ndvi}",
                "GFW: 0 alertas de confianza alta después del 31-12-2020",
            ]
            evidencia = {"jrc_ha_bosque_2020": 0, "worldcover_frac_arboles": 1.0, "ndvi": ndvi,
                         "gfw_alertas_alta": 0, "area_ha": ha, "corrida": "2026-11-27"}
            conn.execute("INSERT INTO evaluaciones VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                         (I[key], I[finca], I[geom], 1, PERIODO_INICIO, "2026-11-27", METODO_AMBIENTAL,
                          db.a_json(fuentes), "verde", db.a_json(razones), db.a_json(evidencia),
                          f"Prototipo semáforo satelital LeadAxiom, corrida del 2026-11-27 sobre el polígono OSM "
                          f"way {way} (prototipos/semaforo_satelital/README.md)", 0, 1,
                          "2026-11-27T12:00:00+00:00", s()))

        entregas = [
            ("e-a1", "f-mirador", "g-mirador", 100_000, 11.2, 92.0, "2026-11-24T13:20:00+00:00"),
            ("e-b1", "f-palma", "g-palma", 80_000, 11.5, 93.5, "2026-11-25T14:05:00+00:00"),
            ("e-c1", "f-naranjos", None, 45_000, 12.1, 95.0, "2026-11-25T15:40:00+00:00"),
            ("e-a2", "f-mirador", "g-mirador", 62_500, 11.8, 94.0, "2026-11-26T12:10:00+00:00"),
        ]
        for key, finca, parcela, peso, hum, factor, fecha in entregas:
            conn.execute("INSERT INTO entregas VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                         (I[key], I["acopio"], I[finca], I[parcela] if parcela else None, peso, hum, factor, fecha,
                          I["u-hernan"], "semilla", s()))

        conn.execute("INSERT INTO lotes VALUES (?,?,?,?,?,?,?,?,?,?)",
                     (I["lote-1"], "LX-2611-7Q4", I["acopio"], "2026-11-26T16:30:00+00:00", I["u-hernan"],
                      "semilla", "consolidado", None, None, s()))
        conn.executemany("INSERT INTO componentes VALUES (?,?,?)", [
            (I["lote-1"], I["e-a1"], 100_000), (I["lote-1"], I["e-b1"], 80_000), (I["lote-1"], I["e-c1"], 45_000),
        ])
        conn.execute("INSERT INTO accesos_compartidos VALUES (?,?,?,?,?,?,?)",
                     (I["acceso-1"], I["lote-1"], I["org-expo"], "expediente_sin_predial", I["u-hernan"],
                      "2026-11-26T16:35:00+00:00", s()))
    return True


def main() -> None:
    if "--reset" in sys.argv and config.DB_PATH.exists():
        for sufijo in ("", "-wal", "-shm"):
            p = config.DB_PATH.with_name(config.DB_PATH.name + sufijo)
            if p.exists():
                p.unlink()
    conn = db.conectar()
    db.inicializar(conn)
    print("Escenario sembrado." if sembrar(conn) else "La base ya tenía datos (usa --reset para reiniciar).")
    print("Usuarios de demo:", ", ".join(f"{u} (PIN {p})" for _, u, _, p, _, _ in USUARIOS_DEMO))


if __name__ == "__main__":
    main()
