---
name: registro-brainstorming
description: "Usar SIEMPRE al cerrar una sesión de brainstorming (o cuando el usuario pida registrar/resumir lo conversado con la IA). Crea o actualiza el registro de la sesión en docs/brainstorming/ para que todo el equipo tenga trazabilidad de las ideas, decisiones y pendientes."
---

# Registro de brainstorming

Este skill deja constancia escrita de cada sesión de brainstorming con la IA,
para que cualquier miembro del equipo pueda retomar el trabajo sin haber
estado en la conversación.

## Cuándo usarlo

- Al terminar una sesión con el skill `brainstorming` (cuando se aprueba el
  diseño, se descarta la idea o la conversación se pausa).
- Cuando el usuario pida "registra esto", "guarda el resumen", etc.
- Si una sesión continúa un tema ya registrado, **actualiza** ese archivo
  (añade una sección `## Seguimiento YYYY-MM-DD`) en vez de crear otro.

## Dónde y cómo se llama el archivo

`docs/brainstorming/YYYY-MM-DD-<tema-en-kebab-case>.md`

Ejemplo: `docs/brainstorming/2026-11-27-deteccion-roya.md`

Después de crearlo, añade una línea al índice `docs/brainstorming/README.md`
en la tabla de sesiones (la más reciente arriba).

## Qué escribir

Usa la plantilla `docs/brainstorming/_plantilla.md`. Reglas:

- **En español**, claro y breve: un resumen, no una transcripción.
- Registra **quién participó** (pregunta el nombre si no lo sabes; usa
  `git config user.name` como valor por defecto).
- Separa lo que **decidió el equipo** de lo que **propuso la IA** y nadie
  confirmó todavía.
- Incluye las **alternativas descartadas** y por qué: evita repetir
  discusiones.
- Enlaza el documento de diseño si se generó uno (en `docs/specs/`).
- Lista los **pendientes** con responsable si se conoce.
- No incluyas secretos, claves ni datos personales sensibles.

## Al terminar

Di al usuario en una línea dónde quedó el registro y sugiere hacer commit
para que el equipo lo vea.
