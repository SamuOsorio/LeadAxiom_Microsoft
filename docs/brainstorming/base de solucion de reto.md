# Base de solución de reto — LeadAxiom

Tenemos una dirección clara, pero todavía estamos definiendo el alcance. La idea es construir una solución de trazabilidad centrada en el acopio, que conecte el origen del café con la evidencia que necesita el exportador.

El problema que queremos resolver es este: Hernán recibe café de muchas fincas y lo mezcla. Después, Laura necesita demostrar de dónde salió cada lote y reunir las evidencias para que Anke pueda evaluarlo antes de comprar.

Lo planteado hasta ahora tiene cuatro partes que deben funcionar juntas.

| Parte | Qué haría |
|---|---|
| Registro de fincas | Identificar cada finca, su productor y su ubicación o contorno geográfico. |
| Evaluación satelital | Revisar evidencia de cambios en la cobertura forestal de cada parcela y señalar casos que necesitan investigación. |
| Trazabilidad en el acopio | Registrar entregas, peso, calidad y mezclas, conservando qué cantidad de cada origen compone cada lote. |
| Expediente para exportación | Reunir la composición del lote, sus fincas y las evidencias disponibles para Laura y Anke. |

El flujo completo sería:

Registrar finca → revisar evidencia → recibir café → consolidar lote → conservar su origen hasta la trilla → entregar expediente.

El acopio sigue siendo el punto central. Allí se conecta la finca registrada con el café físico que realmente se recibe. El análisis satelital aporta información sobre la parcela, y los registros de recepción y mezcla permiten vincular esa información con el lote.

Sobre el registro de fincas, hemos explorado varias formas de hacerlo:

- Reutilizar polígonos existentes, si conseguimos acceso.
- Ayudar al productor a ubicar y delimitar su finca sobre un mapa.
- Usar IA para proponer un contorno que una persona revise.
- Enviar técnicos con GPS sin conexión para verificar casos pendientes y realizar controles por muestreo.

Estas son alternativas propuestas, todavía pendientes de elegir y probar. También hemos planteado estados de revisión para las fincas, incluyendo uno de evidencia insuficiente, que permita identificar dónde hace falta una visita o más información.

Los cuatro perfiles participan con responsabilidades distintas. Rosa aporta el origen con apoyo de técnicos. Hernán registra y conserva la trazabilidad. Laura utiliza los datos para preparar el expediente. Anke revisa las evidencias para decidir sobre la compra. Una prima para Rosa sigue siendo una posibilidad comercial por acordar.

El siguiente paso propuesto es cerrar primero un MVP pequeño y comprobable. Proponemos demostrar tres fincas, un acopio y un lote consolidado:

1. Registrar las tres fincas y sus geometrías.
2. Asociar evidencia a cada una y dejar una con información pendiente.
3. Registrar entregas sin conexión.
4. Crear una mezcla conservando orígenes y cantidades.
5. Sincronizar y generar un expediente que muestre evidencias y pendientes.

Antes de construirlo, necesitamos resolver con los perfiles cómo identifica Hernán el café físico, quién valida las fincas y qué evidencia mínima aceptan Laura y Anke. Esas respuestas permitirán fijar el alcance del MVP.
