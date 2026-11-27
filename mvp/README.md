# MVP — Trazabilidad del café (LeadAxiom)

Implementa el diseño de [`docs/specs/2026-11-27-arquitectura-mvp-design.md`](../docs/specs/2026-11-27-arquitectura-mvp-design.md):
recepción y mezclas en el acopio **sin señal**, sincronización sin duplicar kilos,
del número predial a la parcela evaluada, y el expediente por lote para la exportadora.

| Capa | Tecnología |
|---|---|
| PWA | React + TypeScript (Vite), Service Worker (vite-plugin-pwa), IndexedDB con Dexie |
| Mapas | Leaflet + Leaflet-Geoman, GeoJSON |
| API | FastAPI, SQLite (WAL, claves foráneas), sesión firmada, ReportLab (PDF + QR) |
| Satélite | Proceso de trabajos persistente; modo `prototipo` ejecuta `prototipos/semaforo_satelital/semaforo.py` |

## Cómo ejecutarlo

Requisitos: Node 20+, [uv](https://docs.astral.sh/uv/).

```bash
./mvp/iniciar.sh --reset        # compila la PWA, siembra la demo y abre http://localhost:8040
```

Desarrollo con recarga en caliente (dos terminales):

```bash
cd mvp/backend  && uv run uvicorn app.main:app --port 8040 --reload
cd mvp/frontend && npm run dev   # http://localhost:5173, /api se redirige al 8040
```

Pruebas del backend: `cd mvp/backend && uv run pytest`.

### Variables de entorno

| Variable | Por defecto | Uso |
|---|---|---|
| `LEADAXIOM_SECRET` | valor de desarrollo | Firma de la cookie de sesión. **Cambiarla al publicar.** |
| `LEADAXIOM_COOKIE_SEGURA` | `0` | `1` detrás de HTTPS. |
| `LEADAXIOM_SATELITE` | `simulado` | `prototipo` ejecuta el semáforo real (~40 s por parcela, requiere internet; `GFW_API_KEY` opcional). |
| `LEADAXIOM_DB` | `backend/var/leadaxiom.db` | Archivo SQLite. Copias: `sqlite3 leadaxiom.db ".backup copia.db"` + `var/archivos/`. |
| `LEADAXIOM_WORKER_EN_API` | `1` | `0` para correr los trabajos aparte: `uv run python -m app.worker`. |

### Despliegue en Vercel (demo pública)

Desde la **raíz del repo** (el seed lee polígonos de `prototipos/`):

```bash
npx vercel login
npx vercel env add LEADAXIOM_SECRET production   # valor aleatorio largo
npx vercel deploy --prod
```

`vercel.json` compila la PWA como estático y `api/index.py` expone FastAPI como
función Python (`requirements.txt` en la raíz). `.vercelignore` sube solo `api/`,
`mvp/` y `prototipos/`.

Límites propios de Vercel: SQLite vive en `/tmp`, así que **cada arranque en frío
vuelve al escenario sembrado** y dos instancias no comparten datos; el hilo de
trabajos solo avanza mientras la función atiende peticiones. Para un piloto con
datos persistentes, usar un servicio con disco (o PostgreSQL).

## Personas de la demostración

| Usuario | PIN | Rol | Qué hace |
|---|---|---|---|
| `hernan` | 2468 | Jefe de acopio | Recibe, arma lotes, despacha y comparte expedientes |
| `diana` | 1357 | Técnica de campo | Registra fincas y confirma la parcela cafetera |
| `laura` | 1111 | Exportadora (Café del Pacífico) | Consulta expedientes compartidos y descarga el PDF |
| `mateo` | 9999 | Otra exportadora | Prueba de denegación por ID o QR |

Escenario sembrado: tres fincas (El Mirador y La Palma con parcela y evaluación
real del prototipo; Los Naranjos de Rosa con número predial pendiente de
catastro), cuatro entregas y el lote `LX-2611-7Q4` ya compartido con Laura.

## Guion sugerido (≈5 min)

1. **Hernán** (celular o ventana angosta) → *Envíos* → **Autorizar este equipo**.
2. Activar **Simular sin señal** (o apagar la red). *Recibir*: El Mirador, 70 kg,
   humedad 12,8 → tiquete con sello **Guardado en el equipo**. Recargar la página:
   sigue ahí.
3. *Mezclar*: elegir entregas → **Guardar lote** → etiqueta de saco con QR.
   Los kilos quedan reservados; otra mezcla no puede volver a usarlos.
4. Activar **Perder la próxima respuesta**, quitar *sin señal* y sincronizar: el
   servidor guarda pero el equipo no se entera; el reintento recibe **la misma
   confirmación** (sin duplicar kilos).
5. En el lote, **Compartir** con Café del Pacífico.
6. **Diana** → *Fincas* → Los Naranjos: llegó el lindero catastral; **Ajustar sobre
   el lindero** hasta el cafetal → **Confirmar parcela** → evaluación en cola.
7. **Laura** → *Expedientes*: composición, mapa de parcelas, faltantes agrupados
   (catastro / parcela / satélite) y **PDF**.
8. **Mateo** abre el mismo enlace del QR → *No existe o no tienes acceso*.

## Qué cubre del spec

| Criterio | Dónde se prueba |
|---|---|
| 1 Captura offline y reapertura | PWA + Dexie (recorrido en navegador) |
| 2 Reintento tras corte → misma confirmación | `test_reintento_tras_corte…` + interruptor de demo |
| 3 UUID con otro contenido / mezcla que excede saldo | `test_uuid_reutilizado…`, `test_mezcla_que_excede…` |
| 4 Saldo 70/100, segundo equipo denegado | `test_saldo_70_de_100…` + reserva local en Dexie |
| 5 División 60/40 | `test_division_60_40…` |
| 6, 10 Permisos por organización, ID/QR/PDF directos | `test_laura_ve_pendientes_y_otra_exportadora_no` |
| 7 Reinicio sin duplicar evaluaciones | `test_trabajo_interrumpido_se_recupera…` |
| 8, 13 Versión nueva → evaluación histórica; nunca evaluar solo con lindero | `test_catastro_parcela_y_evaluacion` |
| 12 NPN con cero inicial, error visible sin bloquear | `test_npn_con_cero_inicial…` |

## Límites conocidos (decisiones del plan)

- **Catastro:** `backend/data/extracto_catastro_demo.geojson` es **sintético**. Falta el
  adaptador IGAC/SINIC real (validar acceso con un municipio piloto).
- **Satélite:** en modo `simulado` la evaluación se marca como *simulación, no es
  evidencia* en la interfaz y el PDF. Las dos parcelas sembradas usan las
  corridas reales del prototipo sobre lotes de café de OpenStreetMap.
- **Sesión:** PIN de demostración + cookie firmada; reemplazar por la biblioteca de
  identidad elegida antes del piloto.
- **Mapas base:** se cargan en línea (no se guardan teselas por licencia); los
  polígonos sí se ven sin señal.
- Copilot Studio no está integrado; los endpoints de lectura (`/api/lotes/{id}`,
  `/pendientes`, `/evidencias`) están listos para un conector.
- SQLite en una sola instancia; la evolución a varios acopios es PostgreSQL/PostGIS.
