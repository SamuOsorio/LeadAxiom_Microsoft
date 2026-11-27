# Tecnologías de la solución de trazabilidad del café

- **Fecha de revisión:** 2026-11-27
- **Participantes:** usuario del proyecto + IA
- **Estado:** recomendación tecnológica pendiente de elección del equipo. Yggdrasil se excluye del MVP para las condiciones actuales.
- **Diseño relacionado:** pendiente.

## Objetivo y condiciones confirmadas

Conservar la trazabilidad desde la finca hasta el expediente del exportador,
con el acopio como punto central de recepción y consolidación del café.

- Conectividad de hasta 3G inestable, con periodos sin señal.
- Fincas dispersas que necesitan intercambiar información con el acopio.
- Acceso a Azure no disponible para el usuario.
- Captura asistida de fincas por técnicos y operación del acopio sin aumentar la fila.
- Registro de entregas y mezclas con origen, cantidades y responsables.
- Evaluación ambiental por parcela y expediente por lote con evidencias y pendientes.

El repositorio contiene propuestas documentadas. La compatibilidad descrita
requiere implementación y pruebas en los dispositivos y la red del piloto.

## Por qué descartamos Yggdrasil para el escenario actual

La evaluación se refiere a fincas dispersas con 3G inestable y sin enlaces
alternativos confirmados entre ellas y el acopio.

1. **El transporte depende de enlaces existentes.** Yggdrasil comunica nodos
   sobre redes IP. Si sus conexiones dependen del mismo 3G, al perder señal se
   interrumpe también el camino entre esos nodos. Su recuperación necesita otra
   ruta disponible. [Arquitectura oficial](https://yggdrasil-network.github.io/about.html).
2. **Conectar fincas por otras rutas implica infraestructura adicional.** Habría
   que estudiar relieve, distancias, equipos de enlace, alimentación eléctrica
   y operación en campo. Su costo y disponibilidad están pendientes de comprobar.
3. **La aplicación sigue necesitando persistencia y sincronización.** Los cortes
   requieren guardar operaciones en el dispositivo, reintentar y resolver conflictos
   al recuperar contacto. Agregar un transporte no elimina ese trabajo.
4. **Añade operación y mantenimiento.** Se deben administrar nodos, claves,
   permisos, actualizaciones y firewall. La FAQ oficial mantiene la clasificación
   alpha y declara que su base de código no ha tenido auditoría externa oficial.
   [Estado del proyecto](https://yggdrasil-network.github.io/faq.html).

Por esas razones, la relación entre beneficio, infraestructura y mantenimiento
favorece empezar con captura local y sincronización posterior. Una evaluación
futura de Yggdrasil necesitaría enlaces independientes del 3G y un responsable
operativo definido.

## Top de tecnologías para el MVP

El orden prioriza continuidad durante los cortes, trazabilidad y utilidad para
el acopio. Las tecnologías se complementan y el equipo aún debe confirmar el stack.

| Puesto | Tecnología | Aporte a la solución | Condición de conectividad |
|---|---|---|---|
| 1 | **IndexedDB + Dexie.js** | Conservar fincas, entregas y operaciones pendientes dentro del dispositivo. | Funciona localmente. Implementar y probar persistencia, cuotas y sincronización. |
| 2 | **PWA + Service Workers + React/TypeScript** | Abrir una interfaz ligera de captura, recepción y consulta durante los cortes. | Preparación inicial con conexión y caché de los recursos necesarios. |
| 3 | **Python + FastAPI** | Validar cantidades, registrar mezclas y recibir operaciones sin duplicarlas. | Disponible por red local si corre en el acopio. Las conexiones remotas esperan señal. |
| 4 | **PostgreSQL + PostGIS** | Conservar relaciones entre fincas, entregas y lotes, y consultar geometrías. | Puede funcionar en el servidor del acopio con red local y energía disponibles. |
| 5 | **Leaflet + Leaflet-Geoman + GeoJSON** | Visualizar, dibujar, corregir e intercambiar polígonos de las parcelas. | Guardar geometrías localmente y preparar mapas por zona con derechos de uso offline. |
| 6 | **UUID + códigos QR** | Identificar registros, entregas y lotes físicos con continuidad durante los cortes. | Generación y lectura local. Consultar los datos asociados requiere tenerlos descargados o sincronizar. |
| 7 | **Open Foris Whisp** | Obtener indicadores ambientales por parcela y conservar sus fuentes y resultados. | Solicitar análisis al recuperar conexión y recogerlos de forma asíncrona. |
| 8 | **ReportLab** | Generar el expediente PDF por lote con su composición, evidencias y pendientes. | Puede ejecutarse en el servidor local con los datos disponibles. |

IndexedDB y Dexie cubren el almacenamiento local. La aplicación debe implementar
el intercambio de operaciones con FastAPI y confirmar cuáles aceptó el servidor.
[Documentación de Dexie](https://dexie.org/docs).

El service worker permite preparar recursos y funcionamiento offline de la PWA.
Para móviles que accedan por la red local, configurar HTTPS y un certificado
confiable. [Operación offline de PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation).

Whisp recibe geometrías por API, exige registro y clave, y admite análisis
asíncrono. El backend envía los datos necesarios y conserva los resultados con
fecha y procedencia. [Documentación de Whisp](https://www.openforis.org/whisp-faqs/).

## Flujo propuesto con 3G inestable

1. El técnico prepara la aplicación y los mapas necesarios antes de salir.
2. En finca captura identificación y geometría en el dispositivo.
3. Hernán registra recepción, peso, calidad y composición de lotes en el acopio.
4. Cuando hay contacto con el servidor, se envían registros y geometrías en lotes pequeños.
5. La aplicación conserva cada operación pendiente hasta recibir confirmación durable.
6. Fotos y documentos se comprimen y transfieren después, con progreso persistente.
7. El backend solicita la evaluación ambiental y agrega el resultado cuando esté disponible.
8. Laura y Anke consultan el expediente autorizado con fecha de última actualización.

La aplicación debe mostrar los estados guardado localmente, pendiente y confirmado.
Los reintentos usan IDs únicos. Las mezclas requieren validación transaccional de
cantidades y una política para resolver operaciones concurrentes de varios equipos.
La autorización se aplica por usuario, organización y recurso. Definir vigencia
del acceso offline y revalidación de permisos al sincronizar.

## Capacidades posteriores y alternativas

- **Sentinel-2 y Landsat** se aprovechan mediante el análisis central y Whisp.
  El dispositivo de campo recibe resultados y vistas preparadas por zona.
- **Copilot Studio** puede apoyar consultas de expedientes cuando se confirme
  acceso, licencia y conectividad. La captura continúa durante su indisponibilidad.
- **GitHub Copilot** apoya el desarrollo del proyecto.
- **SAM** queda como exploración para ayudar a delimitar parcelas con validación humana.
- **SQLite** puede servir para una demostración local pequeña. Se recomienda
  PostgreSQL/PostGIS para el diseño con geometrías y varios usuarios concurrentes.
- **Supabase** sigue como alternativa de alojamiento, identidad y almacenamiento
  central. Se evalúa junto con permisos, condiciones del servicio y despliegue.

## Próxima validación

Probar el flujo con tres fincas, un acopio y un lote consolidado. El dispositivo
debe conservar una finca y una entrega tras cerrar y reabrir la aplicación sin
señal. Al recuperar conexión intermitente, los reintentos deben conservar cantidades
sin pérdidas ni duplicados. Incluir dos equipos que intenten asignar los mismos
kilos y una parcela con evidencia pendiente.

Quedan por confirmar experiencia del equipo, dispositivos, duración de los
cortes, volumen de entregas y energía/equipo disponible en el acopio. La prueba
resolverá el alcance antes de cerrar el diseño de implementación.
