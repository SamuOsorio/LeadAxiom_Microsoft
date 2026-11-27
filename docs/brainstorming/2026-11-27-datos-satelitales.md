# Obtención de datos satelitales y prototipo del semáforo

- **Fecha:** 2026-11-27
- **Participantes:** Samuel Osorio (CSA) + IA
- **Estado:** 🟡 En discusión (prototipo funcional, umbrales sin calibrar)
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

- [ ] Agregar el JRC Global Forest Cover 2020 como línea base oficial — SE / equipo
- [ ] Conseguir 1–2 polígonos reales de fincas para calibrar umbrales (Hernán ofreció técnicos) — Samuel
- [ ] Umbral de área y confianza para las alertas de GFW — equipo
- [ ] Evaluar Sentinel‑1 para zonas muy nubladas (ojo con la ladera) — equipo
- [ ] Hacer commit del prototipo — Samuel

## Preguntas abiertas

- ¿Cómo distinguir zoca o poda de pérdida de bosque real? ¿Con la serie temporal o con un registro de renovación de la FNC?
- ¿Qué clasificación de "bosque 2020" aceptarán Anke y la autoridad UE para el café con sombrío?
- ¿El grupo debe pedir una clave de GFW institucional en lugar de una personal?
