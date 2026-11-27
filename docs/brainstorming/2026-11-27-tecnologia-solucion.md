# Tecnologías de la solución de trazabilidad del café

- **Fecha de revisión:** 2026-11-27
- **Participantes:** usuario del proyecto + IA
- **Estado:** base del MVP elegida por el usuario con SQLite. Detalles técnicos del diseño propuestos para revisión.
- **Diseño relacionado:** [Arquitectura del MVP](../specs/2026-11-27-arquitectura-mvp-design.md).

## Decisión vigente del MVP

El usuario eligió PWA React/TypeScript, Service Worker, IndexedDB/Dexie,
UUID/QR, cola de operaciones, FastAPI y SQLite para la demo, con polígonos
GeoJSON y Copilot Studio condicionado al acceso. El diseño relacionado define
un backend único para el acopio y la consulta de Laura. PostgreSQL/PostGIS y la
separación entre servidor de acopio y servicio central quedan como evolución.
Las propuestas de arquitectura anteriores de este registro sirven de antecedente.

### Búsqueda catastral por número predial

La conversación de datos satelitales recoge la decisión del equipo de usar el
número predial como vía principal para recuperar el lindero catastral. La PWA
registra municipio y código sin señal. FastAPI consulta la fuente del IGAC o del
gestor al sincronizar, con importación de un extracto oficial como respaldo.
La capa nacional consultada documenta geometría poligonal y el campo del NPN.
Falta probar una coincidencia completa en el municipio piloto.

El técnico confirma la parcela cafetera con ayuda del lindero, el mapa y,
cuando se requiera, GPS de campo. Se propone evaluar esa parcela versionada con
JRC 2020 y alertas RADD de Sentinel-1. La recepción sigue disponible si falta
el número predial o el polígono, y Laura ve el pendiente en el expediente.

### Entrega comercial y comprador

El usuario confirma que LeadAxiom montará, operará y venderá el servicio. El
despliegue objetivo del MVP es un servidor alojado bajo nuestra operación,
accesible mediante HTTPS; la laptop se usa para desarrollo y pruebas. La PWA
guarda registros durante cortes de 3G y sincroniza después con ese servicio.

La IA recomienda validar una exportadora como cliente pagador inicial y una
cooperativa/acopio proveedor como socio operativo del piloto. Asoexport es un
aliado propuesto de acceso al sector o un posible promotor de contratación
conjunta. Los caficultores participan mediante incorporación asistida financiada
en el contrato. Esta hipótesis requiere validar presupuesto y compra con actores
reales. El esquema propuesto combina incorporación inicial y suscripción con
capacidad incluida. La infraestructura, soporte, copias, actualización y costo
de revisión/visitas forman parte del modelo económico.

El diseño relacionado incorpora alcance por organización, acceso autorizado a
lotes, almacenamiento persistente, copias y recuperación. SQLite se conserva
para el MVP de una instancia. La evolución a varios acopios e instancias prevé
PostgreSQL/PostGIS y almacenamiento de objetos privado.

### Cierre del diseño del MVP

La tabla del usuario fija cuatro momentos de demostración: recepción offline,
mezcla con composición por entrega, reintentos de sincronización y consulta de
faltantes por Laura. El diseño relacionado desarrolla ese flujo con un único
backend SQLite. La IA propone un dispositivo autorizado para recepciones y
mezclas del acopio, reservas locales de cantidades, confirmación idempotente
del servidor y otro navegador para consulta. Este límite se incorporó tras una
revisión técnica del problema de mezclar físicamente el mismo saldo desde dos
equipos aislados. El equipo debe revisar esos detalles antes de construir.

Para el módulo ambiental se propone RADD derivado de Sentinel-1 y trabajos
persistentes con resultados trazables. El análisis directo de escenas RTC queda
para una iteración posterior. Copilot permanece condicionado al acceso y al
endpoint HTTPS disponible. La consulta base del expediente se implementa en web.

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
| 4 | **SQLite para el MVP** | Conservar relaciones entre fincas, entregas y lotes, confirmaciones y geometrías GeoJSON. | Archivo persistente detrás de FastAPI en el servidor de demo. PostgreSQL/PostGIS como evolución. |
| 5 | **Leaflet + Leaflet-Geoman + GeoJSON** | Visualizar, dibujar, corregir e intercambiar polígonos de las parcelas. | Guardar geometrías localmente y preparar mapas por zona con derechos de uso offline. |
| 6 | **UUID + códigos QR** | Identificar registros, entregas y lotes físicos con continuidad durante los cortes. | Generación y lectura local. Consultar los datos asociados requiere tenerlos descargados o sincronizar. |
| 7 | **RADD/Sentinel-1 + procesamiento Python; Whisp como complemento** | Evaluar perturbaciones por parcela con radar y contrastar otras fuentes. | Procesamiento central y asíncrono; sincronizar resultados pequeños al recuperar conexión. |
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

## Antecedente de arquitectura con Sentinel-1 — 2026-11-27

### Evidencia de la conversación de datos satelitales

El registro describe un prototipo exploratorio con WorldCover 2020, cobertura
Esri/IO, Sentinel-2/NDVI y alertas integradas de GFW. Sentinel-1 directo figura
como pendiente. Los umbrales son provisionales y la prueba usó una localización
sin polígono real confirmado. Durante esta revisión el archivo de código citado
en ese registro no se encontró en el checkout; sus resultados se toman como lo
reportado en la conversación, pendientes de reproducción.

Se recomienda incorporar radar conservando la captura offline y la trazabilidad
del acopio. La arquitectura es una propuesta de la IA, pendiente de aprobación
del equipo y validación con parcelas reales.

### Componentes y responsabilidades

| Ubicación | Componente | Responsabilidad |
|---|---|---|
| Teléfono del técnico | PWA React/TypeScript, IndexedDB/Dexie, Leaflet/Geoman | Captura de finca y polígono, mapa preparado y cola local. |
| Acopio | FastAPI + PostgreSQL/PostGIS, accesibles por Wi-Fi local con HTTPS | Recepción, pesos, calidad, movimientos, composición de lotes y salida persistente de sincronización. |
| Servicio central | FastAPI + PostgreSQL/PostGIS | Registro compartido de parcelas, evaluaciones, copia sincronizada de eventos y permisos del portal. |
| Servicio central | Proceso Python con trabajos persistentes en PostgreSQL | Consultar datos satelitales, reintentar consultas, ejecutar análisis y registrar su versión. |
| Servicio central | Almacenamiento privado de archivos | GeoJSON versionado, resultados JSON, recortes y expedientes con acceso autorizado. |
| Portal web | React + API autorizada + ReportLab | Consulta por lote, evidencias, pendientes y PDF para exportador/comprador. |

El servidor del acopio es la autoridad de los movimientos y saldos de su
inventario. Las operaciones enviadas por dispositivos aislados quedan pendientes
de consolidación hasta validar cantidades allí. El servicio central conserva
una copia de los eventos aceptados, con IDs únicos y confirmación durable.
La sincronización utiliza API y eventos, con versiones de registros y resolución
explícita de conflictos. El registro de parcelas admite captura asistida y
revisión de duplicados y de la procedencia del polígono.

### Ruta recomendada del análisis radar

1. Al sincronizar un polígono se crea un trabajo que referencia su versión,
   periodo de evaluación y método.
2. Para el MVP se consultan alertas RADD derivadas de Sentinel-1 a través de
   la integración de GFW. Se conserva fuente, fecha, cobertura y confianza.
3. Para análisis directo de imágenes se incorpora un adaptador a Sentinel-1
   RTC mediante el catálogo STAC de Planetary Computer u otra colección
   verificada. Confirmar cobertura temporal, autorización de lectura y cuotas
   antes de cerrar la elección. Rasterio, NumPy y herramientas STAC pueden
   procesar recortes y series temporales en el servidor.
4. Comparar observaciones con geometría de adquisición y polarización
   compatibles. Evaluar corrección del terreno, sombras, superposición radar,
   ruido y cambios estacionales. Calibrar el método con parcelas conocidas.
5. Contrastar el resultado con referencia de bosque/cobertura de 2020, datos
   ópticos disponibles y evidencia en campo. Resolver la incorporación de JRC
   y fuentes nacionales como pendiente específico de datos.
6. El semáforo considera suficiencia de evidencia, cobertura de cada producto,
   calidad y revisión humana. Las alertas integradas que ya contienen RADD y
   el propio RADD comparten procedencia y no se cuentan como corroboración
   independiente. Conservar conflictos entre mapas como motivo de revisión.
7. La evaluación queda vinculada al polígono evaluado y a los lotes que usen
   ese origen. Una revisión posterior conserva la evaluación histórica y
   genera un aviso sobre los lotes relacionados.

Sentinel-1 adquiere radar con nubosidad y de noche. En ladera se necesita control
de calidad geométrica. RADD está restringido por su máscara de bosque húmedo
tropical primario; una parcela fuera de esa cobertura necesita otras evidencias.
Las señales de perturbación requieren interpretación para distinguir sus causas.

### Resultados y conectividad

- El teléfono envía registros, geometrías y documentos comprimidos cuando hay señal.
- Los procesos centrales consultan imágenes y alertas con su propia conexión.
- El acopio recibe semáforo, fecha, motivos, cobertura y evidencias resumidas.
- El estado gris representa evidencia insuficiente; amarillo requiere revisión;
  rojo prioriza investigación; verde requiere evidencia suficiente sin señales
  relevantes bajo el método validado. La aceptación comercial se registra como
  una decisión humana con responsable y fecha.
- Cada expediente conserva polígono/versiones, fuentes y periodos, identificadores
  de escenas o alertas, parámetros, revisión y composición física del lote.
- Whisp permanece como adaptador complementario. Sus capas deben registrarse
  para controlar la procedencia compartida con otros análisis.

### Alcance de validación

Primero, reproducir el prototipo descrito y asegurar acceso a las colecciones
elegidas. Después, probar una parcela con nubosidad, una con renovación por zoca,
una de ladera y un caso con cambio forestal conocido. Evaluar falsos positivos,
datos insuficientes y tiempos de procesamiento. La demo debe conservar el
registro de entregas durante la indisponibilidad del análisis remoto.

Referencias públicas consultadas:

- [Copernicus: Sentinel-1](https://dataspace.copernicus.eu/data-collections/copernicus-sentinel-missions/sentinel-1).
- [Wageningen: RADD, cobertura y limitaciones](https://www.wur.nl/en/research/products-services/radd-forest-disturbance-alert).
- [Microsoft: ejemplo de acceso a Sentinel-1 RTC](https://github.com/microsoft/PlanetaryComputerExamples/blob/main/datasets/sentinel-1-rtc/sentinel-1-rtc-example.ipynb).
- [Copernicus: procesamiento SAR y corrección del terreno](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/S1GRD.html).
