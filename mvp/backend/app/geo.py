"""Validación de geometrías GeoJSON en WGS84 y área aproximada."""
from __future__ import annotations

import math
from typing import Any

R_TIERRA = 6_378_137.0


class GeometriaInvalida(ValueError):
    pass


def _anillo_area_m2(anillo: list[list[float]]) -> float:
    # Área esférica (Chamberlain & Duquette) — suficiente para parcelas pequeñas.
    if len(anillo) < 4:
        return 0.0
    total = 0.0
    for i in range(len(anillo) - 1):
        lon1, lat1 = anillo[i][0], anillo[i][1]
        lon2, lat2 = anillo[i + 1][0], anillo[i + 1][1]
        total += math.radians(lon2 - lon1) * (2 + math.sin(math.radians(lat1)) + math.sin(math.radians(lat2)))
    return abs(total * R_TIERRA * R_TIERRA / 2.0)


def _validar_anillo(anillo: Any) -> None:
    if not isinstance(anillo, list) or len(anillo) < 4:
        raise GeometriaInvalida("cada anillo necesita al menos 4 posiciones")
    for p in anillo:
        if not (isinstance(p, list) and len(p) >= 2 and all(isinstance(c, (int, float)) for c in p[:2])):
            raise GeometriaInvalida("posición inválida")
        lon, lat = p[0], p[1]
        if not (-180 <= lon <= 180 and -90 <= lat <= 90):
            raise GeometriaInvalida("coordenadas fuera de WGS84 (¿otro sistema de referencia?)")
    if anillo[0][:2] != anillo[-1][:2]:
        raise GeometriaInvalida("el anillo no está cerrado")


def normalizar(obj: Any) -> dict[str, Any]:
    """Acepta Feature o geometría; devuelve la geometría Polygon/MultiPolygon validada."""
    if not isinstance(obj, dict):
        raise GeometriaInvalida("GeoJSON inválido")
    if obj.get("type") == "FeatureCollection":
        feats = obj.get("features") or []
        if len(feats) != 1:
            raise GeometriaInvalida("se espera exactamente una parcela en el archivo")
        obj = feats[0]
    crs = obj.get("crs")
    if crs:
        nombre = str((crs.get("properties") or {}).get("name", ""))
        if not any(t in nombre for t in ("CRS84", "4326")):
            raise GeometriaInvalida(f"sistema de referencia no soportado en el MVP: {nombre}")
    if obj.get("type") == "Feature":
        obj = obj.get("geometry") or {}
    tipo = obj.get("type")
    coords = obj.get("coordinates")
    if tipo == "Polygon":
        for anillo in coords or []:
            _validar_anillo(anillo)
        if not coords:
            raise GeometriaInvalida("polígono vacío")
    elif tipo == "MultiPolygon":
        if not coords:
            raise GeometriaInvalida("multipolígono vacío")
        for pol in coords:
            for anillo in pol:
                _validar_anillo(anillo)
    else:
        raise GeometriaInvalida("solo se aceptan Polygon o MultiPolygon")
    return {"type": tipo, "coordinates": coords}


def area_ha(geom: dict[str, Any]) -> float:
    pols = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
    total = 0.0
    for pol in pols:
        exterior, *huecos = pol
        total += _anillo_area_m2(exterior) - sum(_anillo_area_m2(h) for h in huecos)
    return round(total / 10_000, 3)


def centroide(geom: dict[str, Any]) -> tuple[float, float]:
    pols = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
    pts = [p for pol in pols for p in pol[0][:-1]]
    return (sum(p[1] for p in pts) / len(pts), sum(p[0] for p in pts) / len(pts))
