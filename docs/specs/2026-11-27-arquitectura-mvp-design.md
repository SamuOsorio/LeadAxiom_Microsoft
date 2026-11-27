# Arquitectura del MVP de trazabilidad del café

- **Fecha:** 2026-11-27
- **Base elegida por el usuario:** PWA React/TypeScript, Service Worker, IndexedDB/Dexie, UUID/QR, cola de envíos, FastAPI, SQLite y geometrías GeoJSON. Copilot Studio condicionado al acceso.
- **Estado:** diseño propuesto para revisión del equipo. Los detalles de sincronización, despliegue y análisis ambiental que siguen son decisiones técnicas propuestas por la IA.

## Producto y cliente propuestos

El usuario confirma que LeadAxiom desarrollará, alojará, operará y venderá la
solución. La entrega comercial será un servicio web por suscripción, con
captura offline en los dispositivos del acopio y de los técnicos.

La hipótesis comercial recomendada por la IA es comenzar con una exportadora
como cliente pagador y uno de sus acopios proveedores como sitio de piloto.
La exportadora compra reducción del trabajo del expediente, visibilidad de
orígenes y pendientes y evidencia accesible antes de decidir el despacho.
La cooperativa o empresa que opera el acopio participa mediante un acuerdo
de implementación, capacitación y autorización de intercambio de información.

| Actor | Papel comercial propuesto |
|---|---|
| Exportadora, representada por Laura en el caso | Cliente inicial y pagador propuesto. Deben validarse presupuesto, autoridad de compra y disposición de pago con empresas reales. |
| Cooperativa o empresa que opera el acopio | Socio operativo del piloto y posible comprador posterior para su propia red. Hernán es el usuario operativo. |
| Caficultores | Participantes del registro asistido y beneficiarios. El modelo inicial financia su incorporación dentro del contrato B2B. |
| Asoexport | Aliado propuesto para convocar exportadoras, facilitar un piloto o promover un acuerdo sectorial. Una compra gremial dependería de validar patrocinio y presupuesto. |
| Comprador europeo | Destinatario autorizado de los expedientes compartidos por la exportadora. |

Propuesta de cobro pendiente de validar: incorporación inicial de acopios y
fincas, más suscripción por exportadora con un número incluido de acopios y
evaluaciones. Las visitas de campo y verificación independiente tienen alcance
y costo explícitos. El precio deberá cubrir alojamiento, datos, procesamiento,
soporte y captación/verificación de fincas. Las respuestas del caso son evidencia
del escenario de aprendizaje, y esta propuesta comercial requiere validación real.

## Objetivo

Demostrar que Hernán puede recibir café sin señal, recuperar registros tras
cerrar la aplicación, conservar el origen de las mezclas y enviar operaciones
sin duplicar kilos. El técnico puede registrar el número predial, recuperar el
lindero catastral y confirmar el área de producción para la evaluación
satelital. Laura puede consultar los orígenes del lote y sus faltantes.
Rosa participa mediante registro asistido.

El escenario de demo incluye tres fincas, varias entregas, un lote consolidado,
una finca con polígono pendiente, un dispositivo operativo y otro para consulta
y prueba de rechazo de escrituras no autorizadas.
Se usan datos sintéticos o autorizados. El MVP demuestra hasta el expediente y
el registro de despacho a trilla; el proceso industrial completo queda para una
ampliación. La evaluación ambiental conserva resultados exploratorios y revisión.

## Enfoques considerados

| Enfoque | Evaluación |
|---|---|
| PWA con datos locales + FastAPI y SQLite alojados por LeadAxiom | Seleccionado para el MVP de un acopio y una instancia con almacenamiento persistente. |
| Servidor del acopio y plataforma central con PostgreSQL/PostGIS | Propuesta anterior para una expansión con varios acopios. Se mantiene como evolución posterior. |
| Mesh Yggdrasil | Excluida del MVP dadas la dependencia de enlaces y la conectividad 3G inestable. |

## Componentes

```mermaid
flowchart TD
    H[Hernán / técnico] --> P[PWA React + TypeScript]
    P <--> I[IndexedDB + Dexie\nDatos locales y operaciones pendientes]
    S[Service Worker\nRecursos preparados de la aplicación] --> P
    I -->|Sincronización HTTPS| A[FastAPI\nReglas, permisos e idempotencia]
    A <--> B[SQLite\nRegistros y confirmaciones durables]
    A <--> F[Archivos privados\nGeoJSON, evidencias y PDF]
    A --> T[Consulta catastral por número predial]
    T --> G[IGAC / gestor del municipio]
    T --> B
    A -->|Parcela confirmada| J[Trabajos ambientales persistentes]
    J --> W[Proceso Python\nConsulta RADD / Sentinel-1]
    W --> B
    L[Laura] --> V[Vista de lote y pendientes]
    V --> A
    C[Copilot Studio opcional] -->|Herramientas autorizadas de lectura| A
```

### Cliente

Una aplicación React/TypeScript con rutas de recepción, preparación de mezcla y
consulta del lote. El Service Worker conserva los recursos necesarios para
abrirla después de la preparación inicial. IndexedDB/Dexie almacena datos de
trabajo, borradores, operaciones y respuestas del servidor.

Los registros muestran estados **guardado localmente**, **pendiente de envío**,
**confirmado** y **requiere revisión**. Guardar significa completar una
transacción local antes de informar éxito. Si falla el almacenamiento se muestra
el error y se conserva el formulario para reintentar.

La cola se procesa al abrir la aplicación, al recuperar contacto y al pulsar
sincronizar. Los intentos de conexión prueban el endpoint de salud del backend.
Se aplican reintentos espaciados con variación y lotes pequeños. Las fotos se
comprimen y se envían después de los registros y geometrías.

El MVP usa un único dispositivo autorizado para recepciones y mezclas de ese
acopio. Sus transacciones locales reservan cantidades al guardar la mezcla,
incluyendo operaciones pendientes, y evitan consumir el mismo saldo dos veces.
Hernán puede realizar la mezcla física tras guardar esa composición localmente
y colocar el identificador al lote. La interfaz distingue entre registrado
localmente y confirmado por el servidor, conservando el mismo contenido e ID.

Otros dispositivos pueden consultar y técnicos pueden registrar geometrías,
pero solo el dispositivo operativo puede crear movimientos de inventario. El
backend comprueba esa autorización. Un relevo a otro dispositivo requiere
sincronizar el anterior y revocar su autorización antes de habilitar el nuevo;
la demo no contempla relevo durante una desconexión ni dispositivos clonados.

### Servicio alojado y operado por LeadAxiom

LeadAxiom contrata infraestructura y publica la PWA y FastAPI mediante un dominio
HTTPS. La instancia inicial ejecuta la API y el proceso de trabajos ambientales
con SQLite y archivos privados en almacenamiento persistente. El proceso de
trabajos se despliega junto a la API en esa instancia para acceder al mismo
disco. El proveedor de infraestructura y el presupuesto están pendientes de
elección. La contratación y publicación requerirán autorización y credenciales.

FastAPI concentra permisos, validación, movimientos, sincronización y consulta.
Se activan claves foráneas y transacciones de escritura cortas. SQLite queda
local al servidor alojado. La demo usa una instancia y un archivo accesible
solo a los procesos autorizados de esa instancia.

Hernán usa un celular o computador con la PWA preparada. Con señal guarda y
sincroniza; durante cortes trabaja sobre IndexedDB y conserva su cola pendiente.
La red Wi-Fi del acopio puede aportar acceso a internet cuando esté disponible.
Las consultas satelitales usan la conectividad del servidor alojado.
Laura accede desde su ubicación por el mismo dominio, con los permisos de su
exportadora, y ve la fecha de última sincronización del lote.

LeadAxiom asume operación del alojamiento, certificados, actualizaciones,
monitorización, copias de seguridad y restauración, atención de incidentes y
soporte. Los niveles de disponibilidad y recuperación se definen al preparar
el piloto y su contrato. Se incluyen copias consistentes de SQLite y archivos
fuera de la instancia, y una prueba de restauración.

El paso a varios acopios con escritura concurrente, varias instancias de API y
una oferta comercial ampliada se diseña con PostgreSQL/PostGIS y almacenamiento
de objetos privado. Antes de ampliar el piloto se valida carga, aislamiento,
operación offline por acopio y costo por cliente. El entorno de desarrollo local
queda como herramienta del equipo para construir y probar el servicio.

Se usa autenticación de sesión de una biblioteca mantenida, con cookies seguras,
HttpOnly y protección CSRF para escrituras. Roles de demo: operador/técnico y
revisor. La aplicación preparada permite capturar borradores durante los cortes;
al enviar, el servidor valida sesión, actor y permisos. Una sesión vencida deja
las operaciones pendientes hasta reautenticarse como el mismo usuario. Cambiar
de usuario conserva las colas separadas por actor y restringe su acceso local.

## Modelo mínimo de datos

| Entidad | Contenido mínimo |
|---|---|
| Organización y membresía | UUID, tipo de organización, usuario, rol y relación autorizada con un acopio. |
| Acopio | UUID, organización operadora y dispositivo operativo autorizado. |
| Productor | UUID, nombre de demostración, organización. |
| Finca | UUID, productor, nombre, municipio y estado de identificación. |
| Referencia predial | Finca, municipio, número predial opcional como texto, tipo de identificador, gestor, estado de búsqueda y procedencia. Una finca puede vincularse a varios predios. |
| Geometría | UUID, finca, tipo (lindero catastral o parcela de producción), referencia predial cuando aplique, versión, GeoJSON Polygon/MultiPolygon, fuente, vigencia y estado de revisión. |
| Entrega | UUID, finca y parcela(s) de origen cuando estén identificadas, peso recibido, humedad opcional, fecha, actor y dispositivo. |
| Lote | UUID, fecha, organización, acopio y estado de confirmación/despacho. |
| Acceso compartido | Lote, exportadora destinataria, alcance de información, responsable y fecha de autorización. |
| Componente de lote | Lote, entrega y cantidad asignada. Una entrega puede alimentar varios lotes. |
| Operación de sincronización | UUID, actor, tipo, versión de esquema, contenido, hash del contenido y respuesta aceptada. |
| Evaluación ambiental | UUID, finca, versión de geometría, periodo, fuente, versión del método, calidad, resultado y evidencias. |
| Trabajo ambiental | UUID, geometría y versión, estado, intentos, error y próxima ejecución. |
| Revisión | Responsable, fecha, decisión y observaciones sobre geometría o evaluación. |

Los pesos se almacenan como enteros en gramos y se presentan como kilos.
Cada asignación debe ser positiva. La suma asignada de una entrega nunca puede
superar su peso recibido. El total del lote es la suma de sus componentes.
En esta demo se mezcla café de la misma presentación; la trilla y las mermas
de transformación requieren eventos adicionales en la ampliación.

Todas las lecturas y escrituras se filtran por membresías y acceso compartido
al lote. El servidor obtiene el alcance de la sesión y verifica las relaciones
entre entidades. El QR permite localizar el lote, sujeto a esos permisos. La
vista de la exportadora recibe el expediente que el operador del acopio haya
autorizado compartir, con las mismas restricciones para API, PDF y Copilot.

GeoJSON se guarda como documento validado en SQLite. El backend valida el
sistema de referencia, reproyecta a WGS84, comprueba la geometría y conserva
la procedencia y fecha del conjunto. La vista usa Leaflet/Geoman con recursos
preparados cuando haya conexión.

## Del número predial a la parcela que se evalúa

El equipo eligió el número predial como vía principal para localizar el terreno
en catastro. La detección satelital se aplica después sobre el área de producción
confirmada, que puede cubrir una parte del predio o coincidir con él.

1. **Captura asistida.** Rosa puede aportar el identificador que figure en su
   recibo del impuesto predial o en un documento catastral. El técnico registra
   municipio y código como texto para conservar ceros iniciales. La PWA puede
   guardar ambos sin señal. Al sincronizar, el backend valida el formato según
   la fuente. El Número Predial Nacional (NPN) tiene 30 dígitos. Si se recibe
   un código antiguo, se usa la consulta o equivalencia del gestor para
   resolverlo, y el registro queda pendiente mientras no haya coincidencia.
2. **Consulta catastral.** FastAPI registra el trabajo de consulta en SQLite.
   El proceso alojado busca la coincidencia exacta en los datos del IGAC/SINIC
   o del gestor que cubra el municipio. Se valida primero el acceso real y el
   esquema con un municipio piloto. Si el servicio en línea no está disponible,
   se puede importar un extracto oficial con vigencia conocida y buscar en él.
   Se guardan por separado los estados pendiente, encontrado, sin coincidencia,
   revisión por ambigüedad y error reintentable. Solo una coincidencia inequívoca
   con geometría válida se propone como lindero. Se conserva gestor, fecha,
   identificador de fuente y versión.
3. **Confirmación del área cafetera.** El técnico revisa el lindero con el
   productor y confirma en el mapa dónde se cultivó el café. Si ocupa solo una
   parte, el técnico delimita esa área con un mapa base, ortoimagen o puntos GPS
   de campo. El lindero de origen y la parcela confirmada se guardan con sus
   versiones. Si las áreas no coinciden con el predio esperado o quedan dudas,
   se solicita revisión. La segmentación automática queda para una ampliación.
4. **Ruta asistida cuando falta el número o la geometría.** La recepción y el
   registro de la finca siguen disponibles. El técnico puede levantar el
   polígono con GPS o importar un GeoJSON con procedencia. Un punto preliminar
   ayuda a ubicar el caso y mantiene el faltante de polígono visible. El vínculo
   entre parcela y entrega se confirma en el acopio con el registro de origen.

El número predial completo queda disponible para roles autorizados de registro
y revisión. Se omite del QR, de los datos enviados al proveedor satelital y del
expediente compartido por defecto. A la consulta ambiental se envían el polígono
y un identificador técnico. Si falta el origen específico, Laura ve el pendiente
en su entrega y lote.

## Sincronización e integridad

Cada operación obtiene su UUID al guardarse localmente. La cola envía primero
productor/finca, después entrega y finalmente lote y componentes. Los objetos
incluyen UUID propios para permitir referencias durante los cortes.

`POST /api/sync` procesa cada operación en una transacción independiente y
devuelve estados por UUID. La creación de un lote incluye todos sus componentes
en una sola operación atómica. Las dependencias pendientes se conservan para
reintentar; los conflictos de cantidades requieren intervención del operador.

La misma transacción guarda el movimiento y el comprobante de operación con
su hash. Si se repite un UUID con contenido y actor iguales, retorna la respuesta
guardada. Si cambia su contenido, se rechaza y se informa el conflicto. Si se
corta la comunicación después del commit, el reintento obtiene la confirmación.

Para asignar kilos, el servidor abre una transacción de escritura, calcula
saldos y guarda todos los componentes y su confirmación conjuntamente. El
dispositivo autorizado envía los movimientos en orden y confirma cada uno antes
de enviar el siguiente dependiente. Un saldo insuficiente bloquea la operación
y las dependientes para revisión, conservando el registro local de lo ocurrido
físicamente. Las mezclas físicas quedan registradas y pendientes durante la
investigación. Una sustitución del registro requiere reconciliar previamente
la bodega. Los reintentos de un mismo UUID conservan el contenido.
Las entregas confirmadas se mantienen inmutables en esta demo;
corregir movimientos aceptados requerirá una operación explícita en la ampliación.

La consulta de cambios usa un cursor del servidor y actualiza la copia local.
La cola elimina una operación pendiente solo tras guardar su confirmación en
IndexedDB. El servidor recalcula permisos y saldos en cada escritura.

## Consulta de Laura, expediente y QR

El portal ofrece una tabla de componentes por lote con finca, parcela de
producción, entrega, kilos, evaluación y pendientes. Distingue una consulta
catastral pendiente de una parcela aún sin confirmar y de una evaluación
satelital pendiente. Cada fila enlaza la entrega y la finca correspondientes.

El QR contiene únicamente el identificador del lote. La aplicación lo usa para
abrir el registro local descargado o consultarlo a la API. El acceso a detalles
se autoriza por sesión y organización. El PDF, generado con ReportLab, conserva
composición, fuentes, periodos de evaluación y pendientes a la fecha de emisión.

Copilot Studio es una extensión opcional para responder preguntas con los mismos
endpoints de lectura del portal. Los resultados incluyen IDs y enlaces al portal.
Su credencial se limita a una organización de demostración y a lectura. Antes de
publicar un agente multiusuario se debe preservar la identidad y autorización
del usuario final. La integración se demuestra solo si existe acceso/licencia y
un endpoint HTTPS alcanzable por Copilot; la vista web ofrece la consulta base.

## Evaluación satelital dentro de este MVP

El proceso evalúa la versión confirmada de la parcela de producción. Usa JRC
Global Forest Cover 2020 como referencia de cobertura y consulta alertas RADD
derivadas del radar Sentinel-1 para detectar perturbaciones aun con nubosidad,
dentro de la cobertura del producto. Se conservan el periodo, las fuentes,
la cobertura, la confianza disponible y la versión de la geometría. Los datos
ópticos complementan el resultado cuando hay observaciones útiles. El análisis
directo de escenas Sentinel-1 RTC se reserva para la siguiente iteración.

Un proceso Python consulta los trabajos persistentes de SQLite y hace las
peticiones externas fuera de transacciones de escritura. Al terminar, guarda
resultado y evidencia en una transacción corta. Los trabajos interrumpidos
tienen un vencimiento para recuperarse tras reiniciar. Una clave formada por
versión de geometría, periodo y método evita evaluaciones duplicadas del mismo
trabajo. El estado distingue pendiente, procesando, terminado y error reintentable.

Cuando falten credenciales, cobertura o evidencia suficiente, se muestra el
pendiente. Para una demo preparada se puede importar un JSON de resultado real
con su procedencia; una simulación debe quedar identificada como tal. Las
alertas integradas y RADD conservan su linaje para evitar doble conteo.

La ausencia de polígono o de evidencia suficiente deja el análisis en gris.
Las alertas abren revisión. Se conservan los umbrales como experimentales hasta
calibrarlos con parcelas conocidas, incluyendo café con sombrío, zoca y ladera.
Una nueva versión del polígono deja la evaluación anterior como histórica y la
nueva versión pendiente. Las lecturas muestran esa vigencia.

## API inicial

| Método y ruta | Uso |
|---|---|
| `GET /api/health` | Verificar contacto con el servidor. |
| `POST /api/sync` | Enviar operaciones con IDs y respuestas individuales. |
| `GET /api/changes?cursor=...` | Recuperar cambios autorizados desde un cursor. |
| `GET /api/fincas/{id}` | Ver identidad, geometría vigente y pendientes. |
| `POST /api/fincas/{id}/consulta-predial` | Registrar o reintentar una consulta autorizada del predio asociado a la finca. |
| `GET /api/entregas/{id}` | Ver la entrega y sus asignaciones. |
| `GET /api/lotes/{id}` | Ver composición y total del lote. |
| `GET /api/lotes/{id}/pendientes` | Consultar faltantes por finca y entrega. |
| `GET /api/lotes/{id}/evidencias` | Consultar evaluaciones autorizadas y vigencia. |
| `GET /api/lotes/{id}/expediente` | Descargar PDF con autorización. |

Las rutas de sesión se implementan con la biblioteca elegida por el desarrollador.
Las importaciones de evidencias usan validación de tamaño/esquema y archivos
privados servidos con autorización. El contrato de sincronización se documenta
con ejemplos de confirmación, dependencia pendiente y conflicto de cantidades.

## Criterios de aceptación

1. Preparar la PWA, desconectar, registrar finca/entrega, cerrar y reabrir.
   Se conserva la operación y su estado pendiente. Un fallo de almacenamiento
   muestra error y conserva los valores del formulario.
2. Simular interrupción de respuesta después de que el servidor guarde una
   entrega. Al reintentar se obtiene la misma confirmación y peso único.
3. Reutilizar un UUID con contenido distinto produce conflicto y conserva el
   registro aceptado. Guardar una mezcla falla íntegramente si excede un saldo.
4. Con una entrega de 100 kg, guardar una mezcla offline de 70 kg deja un saldo
   local de 30 kg. Otra propuesta de 70 kg se bloquea antes de la mezcla física.
   Un segundo dispositivo intenta escribir inventario y recibe denegación.
5. Dividir 100 kg entre dos lotes de 60 y 40 conserva ambos orígenes y saldo cero.
6. Laura identifica la finca sin polígono y abre la entrega relacionada. Otro
   usuario sin permisos obtiene denegación también al usar el ID o QR directamente.
7. Reiniciar el backend conserva SQLite, confirmaciones y archivos. Reiniciar
   el proceso ambiental recupera trabajos pendientes sin duplicar evaluaciones.
8. Registrar origen y periodo de la evaluación radar. Un cambio de geometría
   marca su evaluación anterior como histórica y la vigente como pendiente.
9. La consulta del portal y la captura siguen utilizables cuando la consulta
   ambiental esté pendiente. Copilot, si se integra, cita los registros de lectura.
10. Laura accede desde otra ubicación mediante el dominio HTTPS y consulta la
    última copia sincronizada. Una organización ajena recibe denegación al
    consultar el mismo lote, sus archivos o su PDF, también por ID directo.
11. Restaurar SQLite y archivos desde una copia externa recupera los registros
    confirmados y sus evidencias. Registrar los tiempos y datos recuperados.
12. Capturar sin señal un NPN con cero inicial y sincronizarlo intacto. En el
    piloto, resolver un número autorizado contra la fuente o un extracto
    oficial y conservar el lindero con su procedencia. Un error de conexión o
    una búsqueda sin resultado dejan un pendiente visible sin bloquear la entrega.
13. Simular un predio con bosque fuera del cafetal. Confirmar una parcela de
    producción y comprobar que el trabajo ambiental usa esa geometría. Una
    parcela pendiente nunca se clasifica como evaluada con solo el lindero.

Medir tamaño de sincronización, tiempo de captura y recuperación con los
dispositivos y la red de prueba. Los umbrales cuantitativos se ajustan tras esa
medición. Las primeras pruebas usan tres fincas y un volumen pequeño de entregas.

## Secuencia de implementación propuesta

1. Contrato de datos, estados de sincronización y esquema SQLite.
2. Recepción PWA, persistencia y preparación offline.
3. API de sincronización con idempotencia y validación de saldos.
4. Mezclas, QR, vista de lote, pendientes y expediente.
5. Consulta catastral e importación alternativa, confirmación de parcela y
   trabajos de evaluación con JRC 2020 y RADD.
6. Pruebas del recorrido y consulta opcional de Copilot según acceso disponible.
7. Preparación del alojamiento, persistencia, HTTPS, copias y monitorización.
   Desplegar tras contar con proveedor, presupuesto, credenciales y autorización.

## Referencias públicas

- [SQLite como almacenamiento detrás de una API](https://www.sqlite.org/whentouse.html).
- [PWA y funcionamiento offline](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation).
- [RADD, cobertura y señales radar](https://www.wur.nl/en/research/products-services/radd-forest-disturbance-alert).
- [IGAC, consulta por número predial](https://sigi.igac.gov.co/colombia-mapas/como-hacer-una-consulta-catastral/index.html).
- [IGAC/SINIC, capa de terrenos con geometría poligonal y campo predial](https://sigi.igac.gov.co/habilitacion/rest/services/sinic/SINIC_DA/FeatureServer/3).
- [JRC, cobertura forestal de 2020 como insumo para evaluar riesgo](https://forest-observatory.ec.europa.eu/forest).

## Plan de implementación del MVP (2026-11-27)

Aprobado por el usuario al pedir la construcción del prototipo. El código vive
en `mvp/` (`backend/` FastAPI + SQLite, `frontend/` React + TypeScript + PWA).

### Recortes y supuestos del MVP

- **Sesión de demo:** cookie de sesión firmada (Starlette `SessionMiddleware`,
  HttpOnly, SameSite=Lax) con usuarios y PIN de demostración. Las escrituras
  exigen la cabecera `X-LeadAxiom-CSRF` (patrón de cabecera personalizada).
  Antes del piloto se reemplaza por la biblioteca de identidad elegida.
- **Catastro:** adaptador con un *extracto de demostración* sintético
  (`backend/data/extracto_catastro_demo.geojson`), identificado como tal en la
  interfaz. El adaptador real IGAC/SINIC queda pendiente de validar acceso.
- **Evaluación satelital:** dos modos del proceso de trabajos.
  `LEADAXIOM_SATELITE=prototipo` ejecuta `prototipos/semaforo_satelital/semaforo.py`
  (fuentes reales, ~40 s por parcela). `simulado` (por defecto) produce un
  resultado marcado como **simulación, no es evidencia**. Las dos parcelas
  sembradas usan los resultados reales del prototipo (corrida 2026-11-27) con
  su procedencia.
- **Geometrías:** se aceptan GeoJSON Polygon/MultiPolygon en WGS84. Otro CRS se
  rechaza con mensaje (la reproyección queda para la ampliación).
- **Mapas base:** se cargan en línea; no se precachean teselas por licencia.
  Los polígonos se ven sin conexión desde IndexedDB.
- **Copilot Studio:** no se integra en esta iteración; los endpoints de lectura
  quedan listos para un conector.
- **Proceso de trabajos:** hilo dentro de la API en desarrollo, o proceso
  separado con `python -m app.worker`. Usa arrendamientos con vencimiento.

### Identidad visual

Dirección "saco y planilla": colores del pergamino, la tinta y la cereza;
códigos de lote en tipografía de esténcil como la marca de un saco de fique;
estados como sellos de tinta; la recepción como tiquete de báscula; tablas con
rayado de planilla. Fuentes empaquetadas para uso sin conexión.

### Pasos

1. Esquema SQLite, semillas del escenario (3 fincas, entregas, un lote
   compartido) y pruebas del contrato de sincronización.
2. `POST /api/sync` idempotente por UUID + hash, saldos transaccionales,
   dispositivo operativo autorizado, dependencias pendientes; `GET /api/changes`.
3. Lecturas autorizadas (fincas, entregas, lotes, pendientes, evidencias),
   PDF del expediente con ReportLab y QR.
4. Trabajos persistentes: consulta catastral y evaluación ambiental.
5. PWA: Dexie, cola con reintentos y retroceso, recepción, bodega, mezcla con
   reservas locales, etiqueta QR, despacho y compartir con la exportadora.
6. Vista del técnico: registro de finca con NPN como texto, lindero catastral
   y confirmación de la parcela con Leaflet-Geoman.
7. Portal de Laura: lotes compartidos, composición, pendientes, mapa y PDF.
8. Pruebas de los criterios 1–7, 10 y 12 (pytest + recorrido en navegador).
