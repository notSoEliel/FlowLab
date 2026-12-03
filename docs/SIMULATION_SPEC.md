# Especificación de simulación

## Modelo v1

Las estaciones forman una cadena lineal. Cada entidad admitida solicita un servidor de cada estación en orden. Si todos están ocupados, espera en una cola FIFO. El recurso se libera al terminar el servicio y la entidad pasa de inmediato a la estación siguiente. Las colas tienen capacidad ilimitada en el modelo y el número de llegadas está acotado por solicitud.

Cada réplica empieza vacía en el minuto cero. La primera llegada ocurre en cero con llegadas habilitadas y límite positivo. El intervalo posterior y los servicios pueden ser constantes o exponenciales. El intervalo de observación es `[0, H)`. Un evento de llegada o finalización en el minuto exacto de corte queda fuera de la réplica. El reloj acumula tiempos decimales para excluir correctamente los empates con el corte (por ejemplo, diez intervalos de 0,1 min). Al terminar, las entidades admitidas que siguen en cola o en servicio quedan pendientes. Se preserva la identidad admitidas = completadas + pendientes.

## Indicadores

| Indicador | Cálculo | Unidad y límite |
| --- | --- | --- |
| Admitidas | Llegadas procesadas en `[0, H)` | Entidades por réplica |
| Completadas | Salidas de la última estación en `[0, H)` | Entidades por réplica |
| Pendientes | Admitidas menos completadas | Entidades por réplica; censuradas en H |
| Throughput | Completadas × 60 / H | Entidades por hora. Incluye el arranque vacío |
| Espera promedio | Suma de esperas de todas las estaciones dividida por el número de entidades completadas | Minutos por entidad. Indefinida con cero completadas |
| Tiempo promedio en el sistema | Promedio de salida menos admisión, entre las entidades completadas | Minutos por entidad. Indefinido con cero completadas |
| Cola promedio | Área bajo la longitud de cola en `[0, H)` dividida por H | Entidades. Excluye las que están en servicio |
| Cola máxima | Mayor longitud de cola sostenida durante un intervalo de duración positiva | Entidades. Excluye oscilaciones instantáneas por eventos simultáneos |
| Utilización | Área bajo el número de servidores ocupados dividida por H × capacidad | Fracción. Incluye el servicio parcial de pendientes |
| Variabilidad | Desviación estándar muestral del throughput entre replicaciones | Entidades por hora. Indefinida con una réplica |

Los promedios globales de espera y de tiempo en sistema se calculan sobre todas las entidades completadas de todas las réplicas. H se aplica por igual a todas las réplicas. Los indicadores por estación se calculan por réplica y pueden resumirse con promedios de réplicas con el mismo H.

La misma configuración, versión, dependencias y semilla reproduce la ejecución en el mismo entorno. Las ejecuciones con pocas réplicas ofrecen información descriptiva. El motor aún no estima intervalos de confianza, no aplica calentamiento y no pretende representar el estado estacionario. Los tiempos de las completadas pueden subestimar el impacto de la congestión cuando muchas entidades quedan pendientes.

Referencias [control del horizonte en SimPy](https://simpy.readthedocs.io/en/stable/topical_guides/environments.html) y [recursos FIFO de SimPy](https://simpy.readthedocs.io/en/stable/topical_guides/resources.html).
