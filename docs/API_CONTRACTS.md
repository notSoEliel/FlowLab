# Contrato de la API del simulador

La API es JSON y los tiempos se expresan en minutos. Los recursos se representan mediante estaciones en el orden de la cadena.

- `GET /api/health` devuelve `{"status":"ok"}`.
- `POST /api/simulations` devuelve los indicadores de una ejecución. `GET /docs` y `GET /openapi.json` documentan el esquema desde el puerto directo de FastAPI en desarrollo.

Una solicitud mínima:

```json
{
  "schema_version": 1,
  "horizon_minutes": 12,
  "seed": 17,
  "replications": 1,
  "arrivals": {"interval": {"kind": "constant", "minutes": 2}, "limit": 6},
  "stations": [
    {"id": "revision", "name": "Revisión", "capacity": 1, "service": {"kind": "constant", "minutes": 3}}
  ]
}
```

Una distribución constante indica `{"kind":"constant","minutes":3}`. La distribución exponencial usa `{"kind":"exponential","mean_minutes":3}`. Si el intervalo es `null`, no hay llegadas.

| Campo | Restricción |
| --- | --- |
| Horizonte y parámetros temporales | 0,001 a 10 080 minutos |
| Semilla | Entero de 0 a 4 294 967 295 |
| Límite de llegadas | Entero de 0 a 5 000 |
| Estaciones | Entre 1 y 12. ID único de 1 a 64 caracteres, limitado a letras ASCII, números, guion y guion bajo. Nombre de 1 a 80 caracteres tras recorte |
| Capacidad por estación | Entero de 1 a 64 |
| Replicaciones | Entero de 1 a 32 |
| Trabajo por solicitud | Hasta 100 000 visitas planificadas (límite × estaciones × replicaciones) si hay llegadas habilitadas |

La respuesta conserva `schema_version`, `horizon_minutes` y `seed`. `replications[]` incluye la semilla de cada réplica, `admitted`, `completed`, `pending`, `throughput_per_hour`, `mean_wait_minutes`, `mean_time_in_system_minutes` y `stations[]`. Cada estación informa `id`, `name`, `utilization`, `mean_queue_length` y `max_queue_length`. La utilización es una fracción entre 0 y 1.

`summary` devuelve `completed_mean`, `pending_mean`, `throughput_mean_per_hour`, `throughput_sd_per_hour`, `mean_wait_minutes` y `mean_time_in_system_minutes`. Los campos temporales pueden ser `null` si no hubo salidas. La desviación estándar muestral es `null` con una sola réplica. El cliente debe distinguir ausencia de dato y cero.

Los errores de validación usan HTTP 422. El cuerpo de la petición tiene un límite de 64 KiB y devuelve 413 si lo supera. El cliente muestra un aviso y conserva los parámetros editables. La API no requiere base de datos ni credenciales para este incremento.

## Cronología pública del laboratorio

`POST /api/laboratory/trace` recibe `{"config": <SimulationConfig>, "station_id": "etapa-2"}`. La estación debe existir en el modelo. Se aplican las validaciones de simulación y límites más estrictos de una réplica, de una a tres estaciones, hasta 500 llegadas y horizonte de hasta 480 minutos. Esto acota el trabajo a 1 500 visitas. La ruta no necesita cuenta, no persiste datos y devuelve 422 ante entradas inválidas, 413 para cuerpos mayores de 64 KiB y 503 al exceder diez segundos de simulación.

La respuesta 200 contiene `points` (pares `{minute, waiting}` de la cola de la estación indicada), `waiting` (total en espera en **todas** las estaciones al cierre) e `in_service` (total en procesamiento en **todas** las estaciones al cierre). La suma de los dos totales coincide con `pending` para la misma configuración y semilla. Se procesa la ventana `[0, H)` y el punto en H prolonga el último estado observado. La serie es escalonada y omite cambios transitorios dentro de un mismo instante. Con entradas aleatorias describe únicamente la réplica solicitada.

## Demo de la clínica

`POST /api/demos/clinica` recibe `{"capacity":1}` o `{"capacity":2}`. El campo es un entero JSON y controla los recursos de Consulta. Los valores de otros tipos, los campos adicionales y las capacidades fuera de rango devuelven 422. La ruta es pública y usa un escenario fijo de 120 minutos y una sola réplica.

La respuesta 200 contiene `config` con el esquema de solicitud de simulación, `result` con los indicadores de esa ejecución y `queue` con `station_id: "consulta"` y `points`. Cada punto tiene `minute` y `waiting`. El valor describe cuántas entidades están en cola desde ese minuto hasta el punto siguiente. El primer punto está en el minuto 0. El último refleja el estado al cierre, antes de procesar cualquier evento en el minuto 120. El historial y la ruta de simulación general conservan sus contratos.

## Demo de logística

`POST /api/demos/logistica` es una ruta pública sin parámetros ni cuerpo requerido. Ejecuta una réplica fija con semilla 42, horizonte de 30 minutos y 10 llegadas cada 3 minutos desde el minuto 0. Recepción (`log-recepcion`), Empaque (`log-empaque`) y Despacho (`log-despacho`) disponen de un recurso cada una y tiempos de servicio de 1, 4 y 1 minutos, respectivamente.

La respuesta 200 contiene `config`, `result` y `queue` con la misma estructura que la demo de clínica. La cola observada es `log-empaque`. SimPy registra la primera espera en el minuto 4, seis entidades completadas y cuatro pendientes. El tiempo medio de espera de las completadas es 2,5 minutos.

## Cuentas y trabajo guardado

Las rutas de persistencia usan la sesión del mismo origen. Las operaciones de escritura usan el encabezado `Origin` de la aplicación. Los tiempos de auditoría se expresan en UTC. Los IDs son UUID.

| Verbo y recurso | Solicitud | Éxito |
| --- | --- | --- |
| GET `/api/auth/session` | Sin cuerpo | 200, `{"user":null}` o usuario con ID y correo |
| POST `/api/auth/register` | `email`, `password` | 201 y nueva sesión |
| POST `/api/auth/login` | `email`, `password` | 200 y nueva sesión |
| POST `/api/auth/logout` | Sin cuerpo | 204, revoca sesión |
| GET `/api/projects` | Sin cuerpo | 200, lista privada de proyectos |
| POST `/api/projects` | `name` | 201, proyecto |
| GET, PATCH, DELETE `/api/projects/{id}` | PATCH acepta `name` | 200, proyecto, o 204 al borrar |
| GET, POST `/api/projects/{id}/scenarios` | POST acepta `name`, `config` | 200, lista, o 201, escenario |
| GET, PATCH, DELETE `/api/projects/{id}/scenarios/{sid}` | PATCH acepta `name`, `config` o ambos | 200, escenario, o 204 al borrar |
| GET, POST `/api/projects/{id}/scenarios/{sid}/runs` | POST ejecuta la versión guardada, sin cuerpo | 200, lista de resúmenes recientes, o 201, ejecución |
| GET `/api/projects/{id}/scenarios/{sid}/runs/{rid}` | Sin cuerpo | 200, ejecución con configuración y resultados |
| GET `/api/projects/{id}/scenarios/{sid}/runs/{rid}/queue` | `station_id` e índice `replication` desde 1 | 200, `queue`, `replication`, `seed`, `horizon_minutes` |

Proyecto y escenario devuelven `id`, `name`, `created_at` y `updated_at`. Un escenario también devuelve `config` y `scenario_version_id`. Los nombres aceptan entre 1 y 100 caracteres tras recorte. El registro exige contraseñas de entre 12 y 128 caracteres. La sesión no devuelve tokens en el cuerpo.

Cambiar la configuración crea una versión inmutable. Para detectar una edición concurrente, se puede enviar `X-FlowLab-Scenario-Version` en PATCH del escenario o POST de su ejecución. Un conflicto devuelve 409 y permite recargar el escenario. La ejecución contiene `id`, `created_at`, `engine_version`, `scenario_version_id`, `scenario_name`, `seed`, `horizon_minutes`, `replications`, `summary`, `config` y `result`. Los resúmenes omiten los dos últimos campos. `horizon_minutes` y `replications` provienen de la configuración histórica de la ejecución. `scenario_name` refleja el nombre actual del escenario.

Las rutas privadas devuelven 401 sin sesión válida y 404 para recursos ausentes, ajenos o bajo un proyecto/escenario diferente. Si el entorno manual se ejecuta sin base de datos, las rutas de cuenta y persistencia devuelven 503; el contrato de la simulación manual sigue disponible.

La cronología privada reconstruye una sola réplica con la configuración inmutable y la semilla guardada. `queue` tiene la misma estructura y semántica que en la demo. La respuesta lleva `Cache-Control: no-store`. Una estación o réplica ajena a la configuración devuelve 422. Si la versión del motor difiere o los indicadores recalculados discrepan de los guardados, la ruta devuelve 409.

## Comparación de ejecuciones

- `GET /api/projects/{id}/runs` devuelve hasta 100 ejecuciones del proyecto. `?before=<id>` continúa por debajo de la última ejecución visible, con desempate por ID. Los elementos contienen `id`, `scenario_id`, `scenario_name`, `scenario_version_id`, `created_at`, `engine_version`, `seed`, `horizon_minutes`, `replications` y `throughput_per_hour`.
- `GET /api/projects/{id}/runs?run_id=<id>&run_id=<id>` recupera los mismos metadatos para uno o dos UUID en el orden solicitado. La consulta por identificadores admite ejecuciones anteriores a la primera página. Repetir un ID o combinar `run_id` con `before` devuelve 422. Si algún ID solicitado no existe o pertenece a otro proyecto, devuelve 404 para toda la consulta. La respuesta lleva `Cache-Control: no-store`.
- `POST /api/projects/{id}/comparisons` acepta `baseline_run_id` y `alternative_run_id`. Con dos ejecuciones válidas devuelve 200 con metadatos, semillas, desviaciones muestrales, indicadores, estaciones e intervalo cuando corresponda. `baseline_config` y `alternative_config` contienen la configuración inmutable de cada ejecución, aunque el escenario haya cambiado desde entonces. El cambio siempre es alternativa menos base. Los valores desconocidos se representan como `null`.
- La selección repetida devuelve 422. Se devuelve 404 si alguna ejecución no está en el proyecto del usuario. Se devuelve 409 si las ejecuciones guardadas contienen metadatos inconsistentes. La comparación lee las instantáneas persistidas y no vuelve a simular.

## Asistencia local mediante MCP

| Recurso | Entrada | Respuesta 200 |
| --- | --- | --- |
| GET `/api/assistant/status` | Sin cuerpo | `enabled` de configuración y `model` nulo o activo |
| POST `/api/assistant/drafts` | Sesión, origen y `description` de 1 a 2400 caracteres | `model`, `prompt_version` y exactamente uno entre `config` y `clarification` |
| POST `/api/projects/{project_id}/runs/{run_id}/explanation` | Sesión y origen del propietario, sin cuerpo | `model`, `prompt_version`, `observations[]` con `label`, `value`, `unit` y `reference` opcional, `inference` nula o textual, y `proposals[]` con `label` y `detail` |

Cuando existe, `reference` contiene `metric` y `station_id`. Las métricas globales `throughput`, `completed`, `pending`, `mean_wait` y `mean_total` llevan `station_id: null`. `utilization`, `mean_queue` y `max_queue` llevan el ID de la estación en la configuración histórica. El servidor agrega la referencia desde su catálogo de indicadores. Una referencia ausente o nula permite mostrar la observación sin enlace. El proveedor recibe las mismas claves de selección, valores y unidades.

Las dos operaciones de IA son de lectura. La generación devuelve un borrador listo para revisar, sin crear proyectos ni ejecutar SimPy. Solicitar una explicación conserva la ejecución original. El cliente debe volver al editor o solicitar un análisis explícitamente si cambia la selección.

Los estados 429, 502 y 503 representan capacidad ocupada, respuesta del modelo fuera del contrato y proveedor ausente o fallido. Un resultado histórico inconsistente devuelve 409 y una ejecución ajena devuelve 404. El estado configurado no acredita que Ollama esté disponible.
## Experimentos de capacidad

`POST /api/projects/{project_id}/scenarios/{scenario_id}/experiments/capacity` requiere sesión, origen autorizado y propiedad del escenario. Recibe `station_id` y `capacities`, de dos a cinco enteros distintos entre 1 y 64, incluyendo la capacidad actual de esa estación. Lee una instantánea de la configuración guardada y la usa para todo el barrido. Conserva el orden de las capacidades solicitadas y modifica solo la de la estación elegida.

Devuelve `scenario_version_id`, `engine_version`, `station_id`, `station_name`, `baseline_capacity` y `variants[]` con `capacity`, `result` y `throughput_comparison`. El contraste de rendimiento reutiliza el método de comparación de ejecuciones. El contraste de la base consigo misma es `null`. Los resultados son exploratorios y la ruta no escribe escenarios ni historial.

Se admiten hasta 100 000 visitas planificadas en el conjunto de capacidades. Con llegadas deshabilitadas se presupuestan cero visitas. El servidor reserva un barrido concurrente por proceso, aplica tres segundos de espera por propietario al terminar y comprueba un límite de diez segundos durante la simulación. Responde `422` ante parámetros o presupuesto inválidos, `429` con `Retry-After` cuando el turno está ocupado o el plazo del propietario sigue activo, y `503` si vence el límite. Una desconexión del cliente puede dejar el cálculo en curso hasta que termine o alcance el límite, sin escribir resultados en el historial.

## Fichas de decisión

`GET /api/projects/{project_id}/decisions` devuelve `latest_run`, `latest_run_is_current` y `pinned`. `latest_run_is_current` indica si la versión ejecutada sigue siendo la última del escenario. Los tres valores pueden ser `null` cuando el proyecto todavía no tiene actividad.

`POST /api/projects/{project_id}/decisions` recibe `title`, una `conclusion` opcional de hasta 600 caracteres, `baseline_run_id`, `alternative_run_id` y `pin`. Las dos ejecuciones deben pertenecer al proyecto del propietario. Guarda la ficha y devuelve `201`. `GET /api/projects/{project_id}/decisions/{card_id}` recupera la ficha. `PUT /api/projects/{project_id}/decisions/{card_id}/pin` fija una ficha con el registro del proyecto bloqueado durante la operación. Como máximo hay una ficha fijada por proyecto. Si desaparece una ejecución, su referencia queda en `null` y la ficha conserva el texto y la fecha. Las consultas de las cifras siguen usando el comparador autorizado.
