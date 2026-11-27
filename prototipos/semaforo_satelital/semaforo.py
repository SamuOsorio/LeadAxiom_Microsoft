# /// script
# requires-python = ">=3.11"
# dependencies = [
#   "pystac-client",
#   "planetary-computer",
#   "rasterio",
#   "shapely",
#   "pyproj",
#   "numpy",
#   "requests",
# ]
# ///
"""Prototipo: semáforo satelital de no deforestación para una finca.

Uso:
    uv run semaforo.py --geojson ejemplos/finca.geojson
    uv run semaforo.py --punto 4.98,-75.62 --hectareas 1.4

Línea base oficial: JRC Global Forest Cover 2020 v4 (COG público, lectura parcial)
Fuentes (sin clave): Microsoft Planetary Computer
  - esa-worldcover (2020)        -> línea base: ¿había árboles en 2020?
  - io-lulc-annual-v02           -> cambio árboles 2020 -> último año
  - sentinel-2-l2a               -> caída de NDVI 2020 vs. últimos 12 meses
Opcional (con GFW_API_KEY): alertas integradas de Global Forest Watch.

Es un PROTOTIPO: genera evidencia, no certifica. Los umbrales son provisionales.
"""
from __future__ import annotations

import argparse
import warnings
from concurrent.futures import ThreadPoolExecutor
import json
import math
import os
import sys
from collections import Counter
from datetime import date, datetime, timedelta, timezone

import numpy as np
import planetary_computer
import pystac_client
import rasterio
import requests
from pyproj import Transformer
from rasterio.enums import Resampling
from rasterio.features import geometry_mask
from rasterio.windows import from_bounds
from shapely.geometry import Point, mapping, shape
from shapely.ops import transform as shp_transform

warnings.filterwarnings("ignore", category=DeprecationWarning)

STAC_URL = "https://planetarycomputer.microsoft.com/api/stac/v1"
CORTE_EUDR = "2020-12-31"

# Umbrales provisionales (a calibrar con fincas reales)
MIN_OBS_DESPEJADAS = 3        # obs. despejadas mínimas por periodo y píxel
MIN_COBERTURA_OBS = 0.6       # fracción de la finca con suficientes obs.
CAIDA_NDVI = 0.20             # caída de NDVI que cuenta como posible pérdida
AREA_PERDIDA_HA = 0.05        # área mínima con señal de pérdida (≈5 píxeles)

GFW_HA_POR_PIXEL = 0.01       # alertas integradas en grilla de ~10 m
GFW_CONFIANZAS = {"high", "highest"}  # "nominal" se informa pero no cuenta como señal
JRC_COG = ("/vsicurl/https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/FOREST/GFC2020/"
           "LATEST/single-cog/JRC_GFC2020_V4_COG.tif")

SCL_VALIDOS = {4, 5, 6, 7}    # vegetación, suelo, agua, sin clasificar (no nube/sombra)


# ---------------------------------------------------------------- geometría
def geometria_desde_args(args) -> tuple[dict, str]:
    if args.geojson:
        with open(args.geojson) as f:
            gj = json.load(f)
        if gj.get("type") == "FeatureCollection":
            gj = gj["features"][0]
        geom = gj["geometry"] if gj.get("type") == "Feature" else gj
        return geom, "poligono"
    lat, lon = (float(x) for x in args.punto.split(","))
    # Punto + área declarada -> círculo equivalente (proyección local en metros)
    radio = math.sqrt(args.hectareas * 10_000 / math.pi)
    aeqd = f"+proj=aeqd +lat_0={lat} +lon_0={lon} +units=m"
    a_m = Transformer.from_crs("EPSG:4326", aeqd, always_xy=True).transform
    a_g = Transformer.from_crs(aeqd, "EPSG:4326", always_xy=True).transform
    circulo = shp_transform(a_g, shp_transform(a_m, Point(lon, lat)).buffer(radio, 32))
    return mapping(circulo), f"punto+radio {radio:.0f} m"


def area_ha(geom: dict) -> float:
    g = shape(geom)
    c = g.centroid
    aeqd = f"+proj=aeqd +lat_0={c.y} +lon_0={c.x} +units=m"
    t = Transformer.from_crs("EPSG:4326", aeqd, always_xy=True).transform
    return shp_transform(t, g).area / 10_000


def leer_recorte(href, geom, out_res=None, ref=None, resampling=Resampling.nearest):
    """Lee la ventana que cubre la geometría. Si `ref` (transform, shape, crs) se da,
    remuestrea a esa grilla. Devuelve (array, mascara_dentro, transform, crs)."""
    with rasterio.open(href) as src:
        t = Transformer.from_crs("EPSG:4326", src.crs, always_xy=True).transform
        g = shp_transform(t, shape(geom))
        if ref is None:
            win = from_bounds(*g.buffer(20 if src.crs.is_projected else 0.0002).bounds,
                              transform=src.transform).round_offsets().round_lengths()
            arr = src.read(1, window=win, boundless=True, fill_value=0)
            wt = src.window_transform(win)
        else:
            wt, shp, _ = ref
            win = from_bounds(*rasterio.transform.array_bounds(*shp, wt), transform=src.transform)
            arr = src.read(1, window=win, out_shape=shp, boundless=True, fill_value=0,
                           resampling=resampling)
        dentro = ~geometry_mask([mapping(g)], out_shape=arr.shape, transform=wt)
        return arr, dentro, wt, src.crs


# ------------------------------------------------------------------ fuentes
def catalogo():
    return pystac_client.Client.open(STAC_URL, modifier=planetary_computer.sign_inplace)


def linea_base_jrc(geom):
    """Mapa de bosque de referencia del EUDR (1 = bosque a 31-dic-2020)."""
    try:
        arr, dentro, wt, _ = leer_recorte(JRC_COG, geom)
    except Exception as e:  # noqa: BLE001
        return {"estado": f"error: {e}"}
    c = (wt.c + wt.a * arr.shape[1] / 2, wt.f + wt.e * arr.shape[0] / 2)  # centro (lon, lat)
    px_ha = abs(wt.a * 111_320 * math.cos(math.radians(c[1])) * wt.e * 111_320) / 10_000
    bosque = (arr == 1) & dentro
    return {"estado": "ok", "fuente": "JRC Global Forest Cover 2020 v4 (CC BY 4.0)",
            "frac_bosque_2020": round(float(bosque.sum() / max(dentro.sum(), 1)), 3),
            "ha_bosque_2020": round(float(bosque.sum() * px_ha), 3)}


def linea_base_worldcover(cat, geom):
    items = list(cat.search(collections=["esa-worldcover"], intersects=geom,
                            datetime="2020-01-01/2020-12-31").items())
    if not items:
        return None
    it = items[0]
    arr, dentro, *_ = leer_recorte(it.assets["map"].href, geom)
    vals = arr[dentro]
    nombres = {10: "árboles", 20: "arbustos", 30: "pastos", 40: "cultivos", 50: "construido",
               60: "suelo desnudo", 80: "agua", 90: "humedal", 95: "manglar"}
    reparto = {nombres.get(int(k), str(k)): round(float(v) / vals.size, 3)
               for k, v in Counter(vals.tolist()).most_common()}
    return {"fuente": "ESA WorldCover 2020 v100", "item": it.id,
            "frac_arboles_2020": round(float((vals == 10).mean()), 3), "reparto": reparto}


def cambio_lulc(cat, geom):
    def item_de(anio):
        its = list(cat.search(collections=["io-lulc-annual-v02"], intersects=geom,
                              datetime=f"{anio}-01-01/{anio}-12-31").items())
        return its[0] if its else None

    it0 = item_de(2020)
    anio_fin, it1 = None, None
    for anio in range(date.today().year, 2020, -1):
        it1 = item_de(anio)
        if it1:
            anio_fin = anio
            break
    if not (it0 and it1):
        return None
    a0, dentro, wt, crs = leer_recorte(it0.assets["data"].href, geom)
    a1, *_ = leer_recorte(it1.assets["data"].href, geom, ref=(wt, a0.shape, crs))
    arboles0 = (a0 == 2) & dentro
    perdida = arboles0 & (a1 != 2) & (a1 != 10)  # 10 = nubes
    px_ha = abs(wt.a * wt.e) / 10_000
    anio_fin = (it1.datetime or it1.properties.get("start_datetime", str(anio_fin)))
    anio_fin = str(anio_fin)[:4]
    return {"fuente": f"Esri/Impact Observatory LULC 2020 vs {anio_fin}",
            "items": [it0.id, it1.id],
            "frac_arboles_2020": round(float(arboles0.sum() / dentro.sum()), 3),
            "ha_arboles_a_otro": round(float(perdida.sum() * px_ha), 3)}


def compuesto_ndvi(cat, geom, inicio, fin, ref=None, tesela=None, max_items=15):
    items = list(cat.search(collections=["sentinel-2-l2a"], intersects=geom,
                            datetime=f"{inicio}/{fin}",
                            query={"eo:cloud_cover": {"lt": 80}}).items())
    if not items:
        return None
    # Quedarse con una sola tesela MGRS para que todas compartan grilla
    tesela = tesela or Counter(i.properties["s2:mgrs_tile"] for i in items).most_common(1)[0][0]
    items = sorted([i for i in items if i.properties["s2:mgrs_tile"] == tesela],
                   key=lambda i: i.properties["eo:cloud_cover"])[:max_items]
    if ref is None:  # la primera escena fija la grilla
        _, _, wt, crs = leer_recorte(items[0].assets["B04"].href, geom)
        arr0 = leer_recorte(items[0].assets["B04"].href, geom)[0]
        ref = (wt, arr0.shape, crs)

    def leer(it):
        try:
            red, dentro, *_ = leer_recorte(it.assets["B04"].href, geom, ref=ref)
            nir, *_ = leer_recorte(it.assets["B08"].href, geom, ref=ref)
            scl, *_ = leer_recorte(it.assets["SCL"].href, geom, ref=ref)
        except Exception as e:  # noqa: BLE001 - un item roto no tumba el análisis
            print(f"  aviso: {it.id}: {e}", file=sys.stderr)
            return None
        red, nir = red.astype("float32"), nir.astype("float32")
        # Desde el procesamiento 04.00 (ene-2022) ESA suma 1000 a las reflectancias
        # (BOA_ADD_OFFSET). Sin restarlo, el NDVI reciente sale artificialmente bajo.
        if str(it.properties.get("s2:processing_baseline", "0")) >= "04.00":
            red, nir = red - 1000, nir - 1000
        ok = np.isin(scl, list(SCL_VALIDOS)) & (red > 0) & (nir > 0)
        ndvi = np.where(ok, (nir - red) / np.maximum(nir + red, 1), np.nan)
        return ndvi, dentro, it.datetime.date().isoformat()

    with ThreadPoolExecutor(max_workers=8) as ex:
        resultados = [r for r in ex.map(leer, items) if r is not None]
    pilas = [r[0] for r in resultados]
    fechas = [r[2] for r in resultados]
    dentro = resultados[0][1] if resultados else None
    if not pilas:
        return None
    pila = np.stack(pilas)
    return {"mediana": np.nanmedian(pila, axis=0) if np.isfinite(pila).any() else pila[0],
            "n_obs": np.isfinite(pila).sum(axis=0), "dentro": dentro, "ref": ref,
            "tesela": tesela, "fechas": sorted(fechas), "items": [i.id for i in items]}


def cambio_ndvi(cat, geom, mascara_arboles_fn=None):
    hoy = date.today()
    base = compuesto_ndvi(cat, geom, "2020-01-01", CORTE_EUDR)
    if base is None:
        return None
    rec = compuesto_ndvi(cat, geom, (hoy - timedelta(days=365)).isoformat(), hoy.isoformat(),
                         ref=base["ref"], tesela=base["tesela"])
    if rec is None:
        return None
    dentro = base["dentro"]
    suficiente = (base["n_obs"] >= MIN_OBS_DESPEJADAS) & (rec["n_obs"] >= MIN_OBS_DESPEJADAS) & dentro
    with np.errstate(invalid="ignore"):
        caida = (base["mediana"] - rec["mediana"]) >= CAIDA_NDVI
        vegetado_2020 = base["mediana"] >= 0.6  # proxy de dosel denso en 2020
    senal = caida & vegetado_2020 & suficiente
    wt = base["ref"][0]
    px_ha = abs(wt.a * wt.e) / 10_000
    return {"fuente": "Sentinel-2 L2A, mediana NDVI con máscara SCL",
            "tesela_mgrs": base["tesela"],
            "periodo_base": [base["fechas"][0], base["fechas"][-1]], "n_escenas_base": len(base["items"]),
            "periodo_reciente": [rec["fechas"][0], rec["fechas"][-1]], "n_escenas_reciente": len(rec["items"]),
            "frac_finca_con_obs_suficientes": round(float(suficiente.sum() / dentro.sum()), 3),
            "ndvi_mediano_base": round(float(np.nanmedian(base["mediana"][dentro])), 3),
            "ndvi_mediano_reciente": round(float(np.nanmedian(rec["mediana"][dentro])), 3),
            "ha_caida_ndvi_en_dosel": round(float(senal.sum() * px_ha), 3),
            "items_base": base["items"], "items_reciente": rec["items"]}


def alertas_gfw(geom):
    clave = os.environ.get("GFW_API_KEY")
    if not clave:
        return {"estado": "omitido (sin GFW_API_KEY)"}
    sql = ("SELECT gfw_integrated_alerts__confidence, COUNT(*) FROM results "
           f"WHERE gfw_integrated_alerts__date > '{CORTE_EUDR}' "
           "GROUP BY gfw_integrated_alerts__confidence")
    r = requests.post("https://data-api.globalforestwatch.org/dataset/gfw_integrated_alerts/latest/query/json",
                      headers={"x-api-key": clave}, json={"sql": sql, "geometry": geom}, timeout=60)
    if r.status_code != 200:
        return {"estado": f"error HTTP {r.status_code}", "detalle": r.text[:300]}
    return {"estado": "ok", "fuente": "GFW integrated alerts (GLAD-L, GLAD-S2, RADD)",
            "alertas_por_confianza": r.json().get("data", [])}


# ---------------------------------------------------------------- semáforo
def semaforo(jrc, wc, lulc, ndvi, gfw):
    razones = []
    if jrc.get("estado") == "ok" and jrc["ha_bosque_2020"] < AREA_PERDIDA_HA:
        razones.append(f"JRC 2020: sin bosque en la finca ({jrc['ha_bosque_2020']} ha) → "
                       "no hay bosque que deforestar según la referencia del EUDR")
        otras = []
        if ndvi and ndvi["ha_caida_ndvi_en_dosel"] >= AREA_PERDIDA_HA:
            otras.append(f"NDVI {ndvi['ha_caida_ndvi_en_dosel']} ha")
        if wc and wc["frac_arboles_2020"] > 0.3:
            otras.append(f"WorldCover ve {wc['frac_arboles_2020']:.0%} de árboles (¿sombrío?)")
        if otras:
            razones.append("informativo, no cambia el color: " + "; ".join(otras))
        return "🟢 VERDE", razones
    if jrc.get("estado") == "ok":
        razones.append(f"JRC 2020: {jrc['ha_bosque_2020']} ha de bosque en la finca → se evalúa cambio")
    if wc is None or ndvi is None:
        return "⚪ GRIS", ["faltan datos de línea base o de Sentinel-2"]
    if ndvi["frac_finca_con_obs_suficientes"] < MIN_COBERTURA_OBS:
        return "⚪ GRIS", [f"solo {ndvi['frac_finca_con_obs_suficientes']:.0%} de la finca tiene "
                          f"≥{MIN_OBS_DESPEJADAS} observaciones sin nube por periodo"]
    senales = 0
    if lulc and lulc["ha_arboles_a_otro"] >= AREA_PERDIDA_HA:
        senales += 1
        razones.append(f"LULC: {lulc['ha_arboles_a_otro']} ha pasaron de árboles a otra cobertura")
    if ndvi["ha_caida_ndvi_en_dosel"] >= AREA_PERDIDA_HA:
        senales += 1
        razones.append(f"NDVI: {ndvi['ha_caida_ndvi_en_dosel']} ha de dosel con caída ≥{CAIDA_NDVI}")
    alertas = gfw.get("alertas_por_confianza", [])
    gfw_ha = GFW_HA_POR_PIXEL * sum(int(a.get("count", 0)) for a in alertas
                                    if a.get("gfw_integrated_alerts__confidence") in GFW_CONFIANZAS)
    if gfw_ha >= AREA_PERDIDA_HA:
        senales += 1
        razones.append(f"GFW: {gfw_ha:.2f} ha con alerta de confianza alta después de {CORTE_EUDR}")
    if senales >= 2:
        return "🔴 ROJO", razones + ["varias fuentes coinciden → visita de campo"]
    if senales == 1:
        return "🟡 AMARILLO", razones + ["una sola señal → revisión humana de imágenes"]
    base = max(wc["frac_arboles_2020"], (lulc or {}).get("frac_arboles_2020", 0))
    razones.append(f"sin señales de pérdida; árboles en 2020 ≈ {base:.0%} de la finca")
    if base > 0.3:
        razones.append("ojo: puede ser café con sombrío clasificado como bosque")
    return "🟢 VERDE", razones


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = p.add_mutually_exclusive_group(required=True)
    g.add_argument("--geojson")
    g.add_argument("--punto", help="lat,lon")
    p.add_argument("--hectareas", type=float, default=1.0, help="área declarada si se usa --punto")
    p.add_argument("--salida", help="ruta del JSON de evidencia")
    args = p.parse_args()

    geom, modo = geometria_desde_args(args)
    print(f"Finca: {modo}, {area_ha(geom):.2f} ha")
    cat = catalogo()
    print("1/5 Línea base oficial EUDR (JRC GFC2020)…")
    jrc = linea_base_jrc(geom)
    print("2/5 Línea base 2020 (ESA WorldCover)…")
    wc = linea_base_worldcover(cat, geom)
    print("3/5 Cambio de cobertura (Esri LULC)…")
    lulc = cambio_lulc(cat, geom)
    print("4/5 Sentinel-2 NDVI 2020 vs. últimos 12 meses (puede tardar)…")
    ndvi = cambio_ndvi(cat, geom)
    print("5/5 Alertas GFW…")
    gfw = alertas_gfw(geom)

    color, razones = semaforo(jrc, wc, lulc, ndvi, gfw)
    evidencia = {
        "generado": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "fecha_corte_eudr": CORTE_EUDR, "geometria": geom, "modo_geometria": modo,
        "area_ha": round(area_ha(geom), 3),
        "umbrales": {"min_obs": MIN_OBS_DESPEJADAS, "min_cobertura_obs": MIN_COBERTURA_OBS,
                     "caida_ndvi": CAIDA_NDVI, "area_perdida_ha": AREA_PERDIDA_HA},
        "jrc_gfc2020": jrc, "worldcover_2020": wc, "lulc": lulc, "sentinel2_ndvi": ndvi, "gfw": gfw,
        "semaforo": color, "razones": razones,
        "aviso": "Prototipo. Evidencia de apoyo, no certificación.",
    }
    print(f"\nSEMÁFORO: {color}")
    for r in razones:
        print(f"  - {r}")
    if args.salida:
        with open(args.salida, "w") as f:
            json.dump(evidencia, f, ensure_ascii=False, indent=2)
        print(f"\nEvidencia guardada en {args.salida}")
    else:
        resumen = {k: v for k, v in evidencia.items() if k not in ("geometria",)}
        if ndvi:
            resumen["sentinel2_ndvi"] = {k: v for k, v in ndvi.items() if not k.startswith("items")}
        print(json.dumps(resumen, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
