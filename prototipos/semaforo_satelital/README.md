# Prototipo: semáforo satelital por finca

Prueba de concepto para validar **cómo obtener los datos satelitales** del
flujo descrito en `docs/brainstorming/2026-11-27-eslabon-prioritario.md`
(semáforo 🟢🟡🔴⚪). Genera evidencia de apoyo, **no certifica**.

## Uso

```bash
set -a; . ./.env; set +a                      # carga GFW_API_KEY (opcional)
uv run semaforo.py --geojson ejemplos/osm_quindio_518704091.geojson --salida evidencia.json
uv run semaforo.py --punto 4.985,-75.615 --hectareas 1.4
```

`uv` instala las dependencias solo (bloque PEP 723 del script). Tarda unos 40 s por finca.

## Fuentes

| Señal | Fuente | Acceso |
|---|---|---|
| **Bosque a 31‑dic‑2020 (referencia EUDR)** | JRC Global Forest Cover 2020 v4 (10 m, CC BY 4.0) | COG público de 38 GB en el FTP del JRC; se lee solo la ventana de la finca (~3 s) |
| Árboles en 2020 | ESA WorldCover 2020 (10 m) | Planetary Computer, sin clave |
| Árboles → otra cobertura | Esri/IO LULC anual 2020 vs. último año (10 m) | Planetary Computer, sin clave |
| Caída de NDVI en dosel | Sentinel‑2 L2A, mediana de 15 escenas por periodo, máscara SCL, corrección del offset 2022 | Planetary Computer, sin clave |
| Alertas GLAD/RADD | GFW integrated alerts | Data API de GFW, requiere clave (en `.env`, no se sube al repo) |

## Reglas provisionales del semáforo

1. 🟢 **verde por línea base:** el JRC no ve bosque en 2020 (< 0,05 ha). Las
   demás señales se registran como informativas.
2. ⚪ gris: menos del 60 % de la finca tiene ≥3 observaciones sin nube por periodo.
3. 🔴 rojo: ≥2 fuentes con señal de pérdida ≥0,05 ha.
4. 🟡 amarillo: 1 fuente con señal.
5. 🟢 verde: hay bosque en 2020 pero ninguna señal de pérdida.

Las alertas de GFW cuentan solo si son de confianza `high` o `highest`, a
~0,01 ha por píxel.

## Ejemplos (`ejemplos/`)

- 6 polígonos de cultivos de café de **OpenStreetMap** (`crop=coffee`, ODbL)
  en Cauca, Quindío, Antioquia, Tolima, Santander y Nariño, de 1,3 a 6,1 ha. Son
  lotes de café mapeados por voluntarios, **no linderos catastrales ni fincas
  verificadas**.
- `control_guaviare_deforestacion.geojson`: zona de control de 123 ha con
  deforestación conocida (no es una finca).

## Resultados (2026-11-27)

| Caso | JRC bosque 2020 | WorldCover árboles | NDVI 2020→último año | GFW (alta) | Semáforo |
|---|---|---|---|---|---|
| Chinchiná (punto, 1,4 ha) | 0 ha | 60 % | 0,72 → 0,75 | 0 | 🟢 |
| OSM Antioquia (2,7 ha) | 0 ha | 99 % | 0,68 → 0,89 | 0 | 🟢 |
| OSM Cauca (1,3 ha) | 0 ha | 100 % | 0,77 → 0,80 | 0 | 🟢 |
| OSM Nariño (1,8 ha) | 0 ha | 100 % | 0,86 → 0,79 | 0 | 🟢 |
| OSM Quindío (1,9 ha) | 0 ha | 100 % | 0,84 → 0,88 | 0 | 🟢 |
| OSM Santander (6,1 ha) | 0 ha | 99 % | 0,74 → 0,86 | 0 | 🟢 |
| OSM Tolima (1,7 ha) | 0 ha | 100 % | 0,86 → 0,90 | 0 | 🟢 |
| **Control Guaviare** (123 ha) | 70 ha | — | 2,5 ha con caída | 11,6 ha | 🔴 |

### Hallazgos

- **El JRC 2020 no cuenta el café como bosque** (0 ha en las 7 fincas). El lector
  sí funciona: en la Amazonía da 100 % y en Guaviare 57 %.
- **WorldCover sí lo cuenta: ve el café como "árboles" (99–100 %).** Usarlo como
  línea base habría puesto bajo sospecha a todas las fincas. Por eso la línea
  base es el JRC y WorldCover queda solo como dato informativo.
- **Bug corregido en el NDVI:** desde el procesamiento 04.00 (2022) ESA suma 1000
  a las reflectancias de Sentinel‑2. Sin restarlo, el NDVI reciente caía 0,2–0,36
  en todas las fincas. La hipótesis anterior de "zoca" era en realidad este
  error. Corregido, el NDVI se mantiene o sube en 6 de las 7 fincas.
- **Esri LULC es ruidoso a esta escala:** marca 0,96 ha de "árboles → otro" en
  Antioquia, sin respaldo de otras fuentes.
- El control de Guaviare da 🔴 con tres fuentes que coinciden: las reglas
  distinguen ambos casos.
- Las nubes no fueron problema en ningún caso (100 % con observaciones suficientes).

### Limitaciones

- Faltan fincas reales con linderos verificados y, sobre todo, **fincas
  cafeteras que sí tengan bosque en el JRC**. Sin ellas no se puede calibrar
  la rama amarilla.
- Los umbrales (0,05 ha, caída de NDVI 0,2, 60 % de cobertura) siguen sin calibrar.
- El área por píxel de las alertas de GFW (0,01 ha) es una aproximación.

## Siguientes pasos

1. Pedir a Hernán o a los técnicos 5–10 polígonos reales, incluidos algunos de
   fincas que limiten con bosque.
2. Buscar fincas cafeteras con bosque en el JRC (zonas de frontera agrícola)
   para probar la rama amarilla.
3. Agregar las alertas del IDEAM (SMByC) y evaluar Sentinel‑1 para zonas nubladas.
