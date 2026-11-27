# Eslabón prioritario de la cadena para enfocar la solución

- **Fecha:** 2026-11-27
- **Participantes:** Samuel Osorio (CSA) + IA
- **Estado:** 🟡 En discusión (pendiente validar con preguntas adicionales a los perfiles)
- **Diseño relacionado:** ninguno todavía

## Objetivo de la sesión

Decidir, con la evidencia de los 4 perfiles y los 6 eslabones, en qué eslabón(es)
debe anclarse la solución de trazabilidad, siguiendo la resolución consultiva de
problemas (evidencia → patrones → causa raíz → opciones → prioridad) y
considerando los roles del equipo.

## Contexto clave

- Pregunta del caso: *¿Cómo puede la IA ayudar a construir trazabilidad desde
  fincas pequeñas, con poca señal y baja adopción digital?*
- UE compra 25–27 % del café colombiano; EUDR exige polígono por finca + debida
  diligencia. Anke (compradora) se va a Brasil/Vietnam si no la recibe a tiempo.
- Eslabones 2, 3, 4 y 5 tienen peso **Alto** en trazabilidad; 2 y 3 tienen datos
  **Muy bajos**, 4 **Bajos**.
- Principio Asoexport: primero ordenar el dato por lote; IoT/analítica después.

## Evidencia → patrón

| Perfil | Eslabón | Señal |
|--------|---------|-------|
| Rosa | 2–3 | "Sé de dónde sale mi café, el problema es demostrarlo"; prioridad #1 es precio; humedad; 2G; apps complicadas |
| Hernán | 4 | "Se pierde el rastro cuando junto lotes"; papel→Excel inconsistente; efectivo; sin internet días; "si un sistema les pide mucho, no vuelven" |
| Laura | 5–6 | Sin polígonos ni evidencia; expedientes manuales; costo por lote |
| Anke | Demanda | DD verificable por lote **antes** de firmar; no excluir pequeños |

**Patrón:** el dato de origen *nace* en la finca (2) pero nadie lo captura, y la
cadena de custodia se *rompe* en el acopio (4) al consolidar lotes. Los
problemas de 5, 6 y del comprador son síntomas aguas abajo de esa ruptura.

## Causa raíz (hipótesis, por validar)

Anke no compra ← Laura no tiene evidencia por lote ← la trilla no tiene enlace
con la finca ← el acopio mezcla lotes registrando en papel sin identidad de
finca ← no hay una herramienta offline sencilla en el primer punto de
transacción formal **ni un incentivo** para que el productor entregue sus datos.

## Ideas exploradas

| Alternativa | Ventajas | Desventajas | Resultado |
|-------------|----------|-------------|-----------|
| A. App para el productor (eslabón 2) | Dato en la fuente | 550.000 usuarios con 2G y baja adopción; Rosa no quiere aprender tecnología | Descartada como ancla |
| B. Acopio como hub (4) que captura origen (2) una vez y emite eventos de lote hacia 5–6 | Pocos usuarios entrenables, punto de pago (incentivo), allí se mide humedad (cubre 3), Wi‑Fi comunitario posible | Requiere cambiar proceso en la fila de recepción | **Recomendada (propuesta IA)** |
| C. Plataforma de cumplimiento para exportador (6) | Comprador claro, quien paga | No resuelve la falta de dato de origen; ataca el síntoma | Descartada como ancla; es el *destino* del dato |

## Decisiones tomadas

- Ninguna confirmada aún.

## Propuestas de la IA sin confirmar

- Anclar en **Acopio (4)** como eslabón palanca, con **Producción (2)** como
  fuente del dato (polígono capturado una sola vez por finca, en el acopio o por
  un líder/técnico) y **Exportación (6)** como cliente del dato.
- Beneficio (3) entra vía la medición de humedad en el acopio; IoT en fase 2.
- La trazabilidad debe traducirse en **beneficio para Rosa** (prima, pago más
  rápido/digital) o fallará la adopción.
- IA con valor plausible: digitalizar planillas en papel, asistente por voz /
  WhatsApp, verificación satelital de no deforestación, balance de masa por
  finca (kg entregados vs. productividad esperada por ha) para detectar mezcla.

## Pendientes

- [ ] Hacer preguntas adicionales a los 4 perfiles (ver respuesta en chat) — Samuel / equipo
- [ ] Validar la hipótesis de causa raíz con esas respuestas — equipo
- [ ] Repartir análisis por rol (AE, AI, SE, CSAM, CSA) — equipo

## Preguntas abiertas

- ¿Existe prima o pago más rápido por lote trazable que llegue al productor?
- ¿El acopio puede mantener lotes segregados por finca o al menos por grupo?
- ¿Cumplimiento estricto o inclusión? (pregunta de Laura)

## Seguimiento 2026-11-27 — respuestas de los perfiles

### Nueva evidencia

| Perfil | Señal clave |
|--------|-------------|
| Rosa | Acepta si gana pago más rápido o mejor precio; pregunta **quién paga y cómo se comprueba**. La ayudan el técnico del comité y un hijo. Vende casi siempre al mismo acopio. Usa **notas de voz de WhatsApp**. Fila de **30 min a 2 h**. |
| Hernán | **No separa lotes: consolida muchas fincas en un lote → ahí se pierde el rastro** (confirma hipótesis). Ya anota productor, kg, humedad, defectos y pago; un auxiliar lo pasa a Excel. Tiene electricidad y un celular, conectividad intermitente. Técnicos, líderes y certificadoras visitan fincas y **podrían tomar polígonos**; ofrece coordinarlos. |
| Laura | Confirma que el problema real es que **los acopios mezclan**. Expediente: **días a semanas** de trabajo manual. Pagaría **prima a acopios con lotes trazables**, condicionada al costo por lote. |
| Anke | Prima variable, solo si reduce su riesgo y llega **antes de firmar o como máximo antes del embarque**. Verificable = certificación/auditoría, polígono + evidencia satelital con metadatos, firmas digitales, registro interoperable. Valora **pruebas de inclusión** de pequeños productores. |

### Conclusiones

- **Hipótesis validada:** el acopio (4) es el punto de ruptura y el eslabón palanca. Producción (2) es la fuente del polígono; Exportación (6) es el cliente del dato.
- **Insight:** no hace falta separar lotes por finca. Basta con registrar **qué fincas componen cada lote consolidado** y que **todas** tengan polígono verificado (mezcla solo entre orígenes conformes). *Supuesto a validar con la regla EUDR.*
- **Cadena del incentivo (responde a Rosa):** Anke paga prima → Laura paga prima a acopios trazables, financiada con el ahorro de días o semanas por expediente → el acopio la traslada a Rosa como pago más rápido o bonificación. La prueba es el registro de su entrega en el acopio, que le llega como recibo por WhatsApp.
- **Restricciones de diseño confirmadas:** no aumentar la fila (ya es de 30 min a 2 h); el productor no instala nada; los polígonos los toman técnicos o líderes sin conexión; el acopio digitaliza lo que ya anota y agrega el ID de finca; la evidencia llega a Laura antes del contrato.
- **Inclusión como respuesta a Laura y Anke:** la toma de polígonos es gratuita para el productor y no hay apps para él, así que cumplimiento e inclusión no se oponen.

### Pendientes nuevos

- [ ] Confirmar con el equipo la decisión del eslabón (Acopio + Producción → Exportación) — equipo
- [ ] Aceptar la oferta de Hernán de coordinar técnicos y líderes para los polígonos — Samuel
- [ ] Estimar costo por lote vs. ahorro del expediente (lo que pide Laura) — AE / CSA
- [ ] Validar la regla EUDR sobre lotes mezclados de fincas conformes — SE
- [ ] Siguiente sesión: alternativas de solución (flujo MVP) — equipo

### Preguntas abiertas nuevas

- ¿De qué monto mínimo debe ser la prima para que Rosa note la diferencia?
- ¿Volumen diario del acopio en cosecha? (Hernán no lo sabe; ¿lo tiene la cooperativa?)

## Seguimiento 2026-11-27 (2) — reacción de los perfiles a la propuesta

### Nueva evidencia

| Perfil | Señal clave |
|--------|-------------|
| Rosa | Le gusta. Pregunta: **quién le paga exactamente y cuándo**; si hay papeles o firmas; que no le quite días de cosecha; **cómo comprobar que la prima llega**; **quién ve la ubicación de su finca**; monto y forma de pago (efectivo o transferencia). |
| Laura | La aprueba. Exige **integración** con sus expedientes (Excel/PDF) y con RNDC/VUCE/MUISCA; **estimación numérica del costo por lote**; riesgos: consentimiento y propiedad del dato, verificación de no deforestación, **fraude sin control en campo**. Pregunta: quién captura y cómo se validan polígonos contra alertas. |
| Anke | La aprueba con 3 condiciones: 1) vínculo verificable polígono ↔ lote físico (firma/ID del productor); 2) verificación **independiente** de no deforestación; 3) enlace a certificaciones y auditorías. Pregunta: quién captura, **consentimiento** y **unicidad por finca**. |

### Patrón

Los tres convergen en las mismas cuatro preguntas: **quién captura el polígono**, **cómo se valida** (no deforestación y fraude), **consentimiento y quién ve el dato**, y **cómo fluye el dinero**. La elección del eslabón ya no está en discusión; ahora hay que definir el modelo operativo.

### Propuestas de la IA sin confirmar

- **Captura (opción mixta, recomendada):** (a) registro asistido en el acopio: el productor señala su finca sobre imagen satelital, mientras espera en la fila; (b) verificación en campo por técnicos de la cooperativa o líderes, con GPS sin conexión, para una muestra y para todos los casos marcados; (c) certificadoras como auditoría independiente por muestreo.
- **Validación:** cruce automático del polígono con alertas GLAD/GFW y Open Foris contra la fecha de corte del EUDR → semáforo; los rojos van a visita en campo.
- **Antifraude y unicidad:** ID único por finca, ligado a la cédula del productor y al registro SICA si existe; detección de superposición entre polígonos; balance de masa (kg entregados vs. ha × rendimiento esperado).
- **Consentimiento:** se toma una sola vez, en la visita o en el acopio, por nota de voz o firma; el productor es dueño del dato; acceso por roles. Ser honestos con Rosa: por exigencia del EUDR, el exportador, el comprador y la autoridad UE verán la ubicación; no es pública.
- **Dinero:** paga el acopio (su contraparte de siempre), financiado con la prima de Laura; recibo y aviso de la prima por WhatsApp; forma de pago a elección de Rosa.
- **Integración por fases:** MVP = exportar expediente PDF/Excel + eventos GS1 EPCIS; fase 2 = RNDC/VUCE/MUISCA.
- **Costo por lote:** modelo = (captura única por finca amortizada en N cosechas + validación satelital + verificación de la muestra + operación del acopio) ÷ lotes. Faltan datos reales para estimarlo.

### Supuestos a validar (SE)

- EUDR: para parcelas de **menos de 4 ha** podría bastar **un punto GPS** en vez de un polígono. Rosa (1,4 ha) y la mayoría de las fincas entrarían ahí, lo que abarataría mucho la captura. Anke igual pide polígono: confirmar qué exige ella.
- Regla de mezcla de lotes: solo se admiten fincas conformes (pendiente desde el seguimiento anterior).

### Decisiones pendientes del equipo

- [ ] Modelo de captura (en finca / asistido en acopio / mixto) — equipo
- [ ] Datos para el costo por lote: costo de la visita del técnico, fincas por acopio, lotes al año — AE / CSA con Hernán y Laura
- [ ] Monto o rango de la prima y cuándo llega a Rosa — AE con Laura y Anke
- [ ] Política de datos (consentimiento, roles, retención) — SE

## Seguimiento 2026-11-27 (3) — EUDR e ideas de captura de polígonos

### Aclaraciones

- El polígono es el contorno de la finca (lista de puntos GPS). Sirve para probar el origen, cruzarlo con imágenes satelitales (no deforestación después de 2020), hacer el balance de masa y garantizar la unicidad.
- **La verificación la hace la cadena, no la UE.** El operador (Anke) es el responsable legal y presenta la declaración de debida diligencia; Laura la recibe como exigencia contractual; las autoridades UE controlan después, por muestreo y según el riesgo. **Nuestra solución genera evidencia, no certifica.** La evidencia debe resistir una auditoría posterior: metadatos, registro inalterable, retención.
- A validar (SE): fechas de aplicación vigentes del EUDR, nivel de riesgo de Colombia, plazo de retención.

### Ideas de captura (divergencia)

1. Reutilizar datos existentes (SICA/FNC, catastro IGAC, polígonos de certificadoras).
2. Pre-dibujo con IA sobre imágenes satelitales; el humano solo confirma o ajusta.
3. Confirmación asistida en la fila del acopio (tablet sin conexión con mapas descargados).
4. Caminata del lindero con GPS sin conexión (ODK/KoBo/Open Foris Collect), aprovechando las visitas de técnicos.
5. Promotores de trazabilidad: jóvenes de la vereda (p. ej. hijos de caficultores) y mujeres, pagados por finca capturada.
6. Punto por WhatsApp desde la finca + nota de voz describiendo los linderos.
7. Mapeo participativo por vereda: los vecinos validan los linderos entre sí.
8. Captura aprovechando visitas o auditorías ya programadas de certificadoras.
9. Drones por vereda (fase 2).
10. Incentivo: **carril rápido en la fila** del acopio para productores ya registrados.

### Propuesta de la IA sin confirmar: embudo combinado

### Nubosidad (aclaración)

- La deforestación es persistente → bastan composiciones de varias semanas o meses con los pixeles despejados (en el expediente queda el rango de fechas) + radar Sentinel-1 (alertas RADD / alertas integradas de GFW). Ojo: el radar se distorsiona en ladera.
- Línea base de 2020: mapas oficiales ya compuestos (p. ej. cobertura forestal 2020 del JRC).
- Semáforo de **4 colores**: 🟢 / 🟡 / 🔴 / ⚪ **gris = sin datos suficientes → campo con prioridad**. Nunca dar verde sin evidencia.

### Rol del acopio en el flujo (propuesta de la IA)

Los polígonos prueban que **la finca** está limpia; el acopio prueba que **el café del lote salió de esas fincas** (condición 1 de Anke). Flujo: identificar la finca en la recepción (cédula/QR, segundos) → pesaje, humedad y defectos (lo que Hernán ya anota, ahora digital y sin conexión) → **separar por estado de cumplimiento, no por finca**: bodega "apta UE" (finca en verde) vs. "no verificada" (va a EE. UU., Asia, etc.) → balance de masa en la recepción → pago y recibo por WhatsApp → lote consolidado con su composición (evento EPCIS de agregación) → despacho a la trilla con ID de lote y sincronización con el Wi-Fi del acopio. El acopio es además el punto de captura (tablet, promotores) y el canal por donde la prima vuelve a Rosa.

### Siguiente dolor de Hernán (respuesta a la pregunta de priorización)

- **Le quita el sueño:** la humedad en la bodega (lotes que se dañan mientras esperan → pérdida de calidad = pérdida de plata); la seguridad y las vías cortadas que atrasan las salidas.
- **Le cuesta en plata:** controlar la humedad y el personal extra en los picos de cosecha.
- **Le cuesta en confianza:** cualquier cambio que parezca **controlar al productor** (más papeleo, retener el pago) y el **riesgo del efectivo**.
- **Pregunta:** ¿quién financia la capacitación y el equipo?

**Insight (IA, sin confirmar):** humedad y vías son el mismo problema → las vías cortadas alargan la espera en bodega y la espera daña los lotes. La causa es *tiempo en bodega × falta de control*.

**Propuestas de la IA sin confirmar:**
- Fase 1, sin hardware: usar la humedad ya medida en la recepción + los días en bodega para alertar qué lotes están en riesgo y **priorizar su despacho**. Respeta la "madurez por etapas".
- Fase 2: sensores baratos de humedad y temperatura en la bodega.
- **Regla de diseño:** nunca retener el pago. Una alerta del balance de masa o una finca en gris solo cambian a qué bodega va el café, no el pago ni el precio base. El café no verificado se paga igual; el verificado gana un bono.
- La captura digital libera al auxiliar que hoy pasa el papel a Excel → menos personal extra en los picos.
- Financiación, modelo de cofinanciación por validar: exportadoras (equipo para sus acopios proveedores, a cambio de expedientes más baratos); compradoras (prima; la CS3D prevé apoyo a socios pequeños); Asoexport Academy (capacitación); técnicos de la cooperativa y líderes (formación en cascada); programas públicos de conectividad (p. ej. Centros Digitales MinTIC); Microsoft (por explorar con el AE). Hernán no pone dinero por adelantado.

### Embudo de captura (propuesta)

Reutilizar (1) → pre-dibujo con IA (2) → confirmación del productor en la fila (3) o por WhatsApp (6) → validación satelital automática → campo solo para la muestra y los casos en rojo (4/5/8), con validación vecinal (7) como control adicional. Incentivos: carril rápido (10) + prima.
