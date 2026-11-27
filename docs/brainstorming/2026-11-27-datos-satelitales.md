# Obtención de datos satelitales y prototipo del semáforo

- **Fecha:** 2026-11-27
- **Participantes:** Samuel Osorio (CSA) + IA
- **Estado:** 🟡 En discusión (prototipo funcional; decidido: polígono vía número predial)
- **Diseño relacionado:** ninguno todavía · código en [`prototipos/semaforo_satelital/`](../../prototipos/semaforo_satelital/)

## Objetivo de la sesión

Revisar cómo se obtendrían los datos satelitales para la verificación de no
deforestación (semáforo 🟢🟡🔴⚪ propuesto en
[Eslabón prioritario](2026-11-27-eslabon-prioritario.md)) y comprobar con un
prototipo que el acceso a los datos es real, gratuito y viable.

## Contexto clave

- Antes de esta sesión no había código: el uso de satélites solo estaba en
  los documentos de brainstorming (alertas GLAD/GFW, radar Sentinel‑1,
  línea base JRC 2020, semáforo con gris por falta de datos).
- **Todas las fuentes necesarias son públicas y gratuitas.** La mayoría está
  en **Microsoft Planetary Computer** (API STAC, sin clave), lo que encaja
  con el hackathon.
- Planetary Computer **no** tiene el JRC Global Forest Cover 2020 (la
  referencia del EUDR), ni las alertas de GFW o del IDEAM.
- La Data API de **Global Forest Watch** pide una clave gratuita. Se obtuvo
  con el token de sesión de la web de GFW, porque la cuenta se creó con
  Google y no tiene contraseña. La clave tarda unos minutos en activarse y
  vence en un año. Se guarda en un `.env` que git ignora; **no se sube al repo**.

## Prototipo construido

`prototipos/semaforo_satelital/semaforo.py` (se corre con `uv run`, unos 40 s
por finca). Recibe un polígono GeoJSON, o un punto con hectáreas (para fincas
de menos de 4 ha). Devuelve el semáforo y un JSON de evidencia con fuentes,
fechas, IDs de escenas y umbrales.

| Señal | Fuente |
|---|---|
| Árboles en 2020 | ESA WorldCover 2020 (10 m) |
| Árboles → otra cobertura | Esri/IO LULC anual, 2020 contra el último año |
| Caída de NDVI en dosel | Sentinel‑2 L2A: mediana de 2020 contra los últimos 12 meses, sin nubes (SCL) |
| Alertas GLAD/RADD | GFW integrated alerts (con clave) |

Reglas provisionales: ⚪ si menos del 60 % de la finca tiene observaciones
despejadas · 🔴 con ≥2 fuentes con señal · 🟡 con 1 · 🟢 con ninguna.

## Hallazgos de la prueba (punto cerca de Chinchiná, 1,4 ha)

- Resultado: 🟡 amarillo. Solo el NDVI dio señal; **0 alertas de GFW**.
  Como control, la misma consulta en un área de Guaviare con deforestación
  conocida devolvió unos 38.000 píxeles con alerta.
- **Las fuentes se contradicen:** WorldCover ve 60 % de árboles en 2020 y Esri
  0 %. Es el problema del **café con sombrío**: no se puede depender de un
  solo mapa.
- **El NDVI medio bajó de 0,72 a 0,51.** La renovación por **zoca** o la poda
  del café producen la misma caída → con una sola señal nunca se da rojo.
- **Resultado sensible al número de escenas:** con 40 escenas salieron
  0,13 ha con señal (5 min); con 15, 0,39 ha (37 s).
- Nubes: no fueron problema en este punto.
- El punto se eligió a ojo; no se sabe si es una finca real.
- Bug corregido: GFW devuelve el conteo en la columna `count` e ignora el
  alias de la consulta; sin la corrección siempre habría contado 0 alertas.

## Ideas exploradas

| Alternativa | Ventajas | Desventajas | Resultado |
|-------------|----------|-------------|-----------|
| Planetary Computer como fuente principal | Sin clave, API STAC, ecosistema Microsoft | Sin JRC 2020 ni alertas | Usada en el prototipo |
| GFW Data API para alertas | Alertas ya procesadas (GLAD‑L, GLAD‑S2, RADD) | Requiere clave | Usada (opcional por `.env`) |
| Una sola fuente (p. ej. solo NDVI) | Simple | Falsas alarmas por zoca y sombrío | Descartada: se exige coincidencia de fuentes |
| 40 escenas por periodo | Mediana más estable | 5 min por finca | Cambiada a 15 escenas en paralelo (≈40 s); por calibrar |

## Decisiones tomadas

- Ninguna decisión de equipo todavía; el prototipo es exploratorio.

## Propuestas de la IA sin confirmar

- Semáforo por **coincidencia de fuentes**: rojo solo con ≥2 señales;
  amarillo → revisión humana; gris → visita de campo.
- Darle a GFW un umbral de área y de confianza, como las otras fuentes. Hoy
  basta un solo píxel, aunque sea de confianza baja.
- Agregar las alertas del **IDEAM – SMByC** como fuente nacional oficial.
- Tratar el café con sombrío como caso explícito (falsos positivos de "bosque
  2020").

## Pendientes

- [x] Agregar el JRC Global Forest Cover 2020 como línea base oficial — hecho en el seguimiento
- [ ] Conseguir 1–2 polígonos reales de fincas para calibrar umbrales (Hernán ofreció técnicos) — Samuel
- [x] Umbral de área y confianza para las alertas de GFW — hecho (provisional)
- [ ] Evaluar Sentinel‑1 para zonas muy nubladas (ojo con la ladera) — equipo
- [ ] Hacer commit del prototipo — Samuel

## Preguntas abiertas

- ¿Cómo distinguir zoca o poda de pérdida de bosque real? ¿Con la serie temporal o con un registro de renovación de la FNC?
- ¿Qué clasificación de "bosque 2020" aceptarán Anke y la autoridad UE para el café con sombrío?
- ¿El grupo debe pedir una clave de GFW institucional en lugar de una personal?

## Seguimiento 2026-11-27 — línea base JRC y polígonos de prueba

### Qué se hizo

- **JRC Global Forest Cover 2020 v4 integrado como línea base oficial.** Se
  publica como un solo COG de 38 GB en el FTP del JRC (CC BY 4.0). Se lee solo
  la ventana de la finca, en unos 3 s y sin clave. Verificado en la Amazonía
  (100 % de bosque) y en Guaviare (57 %).
- **Polígonos de prueba:** no hay polígonos reales de fincas todavía. Se tomaron
  6 lotes de café de **OpenStreetMap** (`crop=coffee`; hay 251 en Colombia,
  la mayoría de 1 a 4 ha) en Cauca, Quindío, Antioquia, Tolima, Santander y
  Nariño, más una zona de control con deforestación en Guaviare. Están en
  `prototipos/semaforo_satelital/ejemplos/`.
- **Nuevas reglas:** si el JRC no ve bosque en 2020, el semáforo da verde y
  las demás señales quedan como informativas. GFW cuenta solo con alertas de
  confianza alta y con umbral de área.

### Resultados

Las 7 fincas cafeteras dan 🟢 (0 ha de bosque en el JRC, 0 alertas de GFW).
El control de Guaviare da 🔴 (70 ha de bosque en 2020, 11,6 ha con alertas,
caída de NDVI). Tabla completa en el README del prototipo.

### Hallazgos (corrigen lo anterior)

- **⚠️ Corrección:** la caída de NDVI que se atribuyó a la zoca era un **bug**.
  Desde 2022, ESA suma 1000 a las reflectancias de Sentinel‑2 (procesamiento
  04.00). Corregido, el NDVI se mantiene o sube en 6 de las 7 fincas.
- **El JRC no cuenta el café como bosque y WorldCover sí** (99–100 % de
  "árboles"). La línea base debe ser el JRC. Con WorldCover, todas las fincas
  cafeteras habrían quedado bajo sospecha. Esto resuelve en buena parte la
  preocupación por el café con sombrío.
- **Esri LULC es ruidoso a escala de finca** (falsa pérdida de 0,96 ha en
  Antioquia). Sirve como señal secundaria, nunca sola.
- Las nubes no fueron problema en ningún caso probado.

### Propuestas de la IA sin confirmar

- Proponer en el diseño el **JRC 2020 como línea base**, GFW como señal
  principal de cambio, y NDVI y LULC como señales de apoyo.
- Para el piloto, la mayoría de fincas cafeteras saldrían verdes por línea
  base. El trabajo de campo se concentraría en las fincas con bosque en el
  JRC (frontera agrícola), lo que abarata la verificación.

### Pendientes nuevos

- [ ] Pedir a Hernán o a los técnicos 5–10 polígonos reales, incluidas fincas que limiten con bosque — Samuel
- [ ] Encontrar fincas cafeteras con bosque en el JRC para probar la rama amarilla — equipo
- [ ] Confirmar con el SE que el JRC GFC2020 es aceptable como referencia ante Anke y la UE — SE

### Preguntas abiertas nuevas

- ¿El JRC subestima el café con sombrío denso que en realidad sí es bosque según la definición FAO?

## Seguimiento 2026-11-27 (2) — cómo obtener el polígono sin tenerlo

### Problema

No hay polígonos reales de fincas disponibles: el SICA de la FNC es
restringido, no hay datasets abiertos de fincas cafeteras de Colombia y el
catastro del IGAC no se pudo descargar de forma automática.

### Decisión del equipo

- ✅ **El polígono se obtiene a partir del número predial.** El productor lo
  entrega (viene en el recibo del impuesto predial), se busca el predio en el
  catastro abierto del IGAC y de ahí sale el lindero oficial. Elegida por el
  equipo (Samuel) frente a pedir que el productor dibuje o camine su finca.

### Ajustes propuestos por la IA (sin confirmar)

- **El predio no es el lote de café.** El lindero catastral incluye todo el
  predio (rastrojo, bosque, casa). La IA delimita dentro del predio el área
  con café sobre la imagen satelital y una persona confirma. Sin este paso,
  un predio con un pedazo de bosque que no se cultiva quedaría en amarillo o
  rojo sin razón.
- **El predial no prueba de dónde salió el café.** Prueba que el terreno
  existe; el vínculo con el lote físico lo da el registro en el acopio
  (condición 1 de Anke).
- **Plan B obligatorio (inclusión):** muchos productores no tienen el predio
  a su nombre (poseedores, arrendatarios, sucesiones sin trámite) o el
  catastro rural está desactualizado. Para ellos: punto GPS + hectáreas
  declaradas (posible en el EUDR para fincas de menos de 4 ha).
- **Escalonar por riesgo:** el punto sirve para todos desde el día 1; el
  polígono del predial se prioriza en fincas cerca de bosque según el JRC.

### Pendientes nuevos

- [ ] Confirmar que el número predial viene en el recibo y que la capa de terrenos del catastro abierto del IGAC lo trae como campo consultable (geoportal sin respuesta el 2026-11-27) — SE
- [ ] Descargar el catastro de un departamento cafetero (p. ej. Quindío) para probar la búsqueda por número predial con el semáforo — Samuel
- [ ] Estimar qué porcentaje de productores tiene el predio a su nombre (informalidad de la tierra) — AE / CSA con Hernán
- [ ] Revisar si exponer el número predial es dato personal sensible (consentimiento, Ley 1581) — SE
