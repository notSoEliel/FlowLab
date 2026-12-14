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

La misma configuración, versión, dependencias y semilla reproduce la ejecución en el mismo entorno. Las ejecuciones con pocas réplicas ofrecen información descriptiva. Cada ejecución representa el intervalo desde un arranque vacío. El motor no aplica calentamiento. La comparación de ejecuciones calcula por separado el intervalo del rendimiento cuando procede. Los tiempos de las completadas pueden subestimar el impacto de la congestión cuando muchas entidades quedan pendientes.

Referencias [control del horizonte en SimPy](https://simpy.readthedocs.io/en/stable/topical_guides/environments.html) y [recursos FIFO de SimPy](https://simpy.readthedocs.io/en/stable/topical_guides/resources.html).

## Comparación de ejecuciones guardadas

Se comparan dos ejecuciones de un mismo proyecto, incluyendo dos versiones de un mismo escenario. Se muestra el valor de cada ejecución y el cambio alternativa menos base. Las métricas de conteo son medias por réplica. Se conservan los tiempos ponderados por entidades completadas. Si no se completaron entidades, el tiempo y su diferencia quedan sin dato.

La utilización se muestra como porcentaje, con diferencia en puntos porcentuales. Se emparejan estaciones con el mismo identificador. Si un lado carece de una estación, su valor y su diferencia quedan sin dato. La cola media se promedia entre réplicas y la máxima es el pico más alto.

El análisis destaca el rendimiento, en entidades por hora. Se muestra la desviación estándar muestral de cada ejecución y, cuando las condiciones lo permiten, un intervalo bilateral aproximado del 95 % para el cambio de rendimiento:

- Se usa t pareada con cinco réplicas o más por ejecución y el mismo conjunto de semillas. Se emparejan por semilla guardada, sin depender del orden.
- Se usa t de Welch con cinco réplicas o más por lado y conjuntos de semillas disjuntos. Los grados de libertad usan la aproximación de Welch–Satterthwaite.
- La comparación se queda en los valores observados si cambian el horizonte o el motor, si solo se comparte parte de las semillas, si hay pocas réplicas o si la varianza estimada del contraste es cero. Conteos y congestión pueden depender de cuánto dura la simulación.

Para ambos métodos, las réplicas representan ejecuciones separadas del modelo, con las suposiciones del estimador. El intervalo resume incertidumbre Monte Carlo del modelo configurado. Los tiempos que dejan fuera entidades pendientes y los demás indicadores se muestran descriptivamente. Un intervalo que cruza cero no demuestra equivalencia. Las decisiones operativas requieren evaluar el modelo, sus parámetros y la calidad de los datos.

Referencias [t pareada de NIST](https://itl.nist.gov/div898/handbook/prc/section3/prc311.htm), [Welch de NIST](https://itl.nist.gov/div898/handbook/eda/section3/eda353.htm) y [cuantil Student de SciPy](https://docs.scipy.org/doc/scipy/reference/generated/scipy.special.stdtrit.html).

## Cronología de Consulta en la demo

El escenario ficticio fija las llegadas cada 6 minutos y los tiempos de servicio en 4, 8 y 3 minutos para Recepción, Consulta y Alta. Solo cambia el número de recursos en Consulta. La cronología cuenta las entidades en espera de esa estación. La espera promedio de la ejecución suma las esperas de todas las estaciones y promedia sobre entidades completadas.

La misma réplica de SimPy produce la serie y los indicadores. La cronología empieza vacía en el minuto 0, registra los cambios tras procesar todos los eventos simultáneos y conserva en el minuto 120 el estado inmediatamente anterior al corte. Entre puntos la cola permanece constante. Con un recurso aparecen la primera espera en el minuto 10 y cinco entidades en cola al cierre. Con dos recursos la cola queda vacía durante todo el horizonte.

## Preparación de pedidos

El caso ficticio usa diez llegadas cada tres minutos desde el minuto 0, semilla 42, una réplica y horizonte de 30 min. Cada estación tiene un recurso. Los servicios duran 1 min en Recepción, 4 min en Empaque y 1 min en Despacho. La primera espera frente a Empaque comienza en el minuto 4, cuando llega el segundo pedido desde Recepción.

Las seis salidas ocurren en los minutos 6, 10, 14, 18, 22 y 26. La salida programada en el minuto 30 queda fuera del intervalo observado. Quedan cuatro pedidos pendientes y las esperas de los pedidos completados son 0, 1, 2, 3, 4 y 5 min, con media de `(0 + 1 + 2 + 3 + 4 + 5) / 6 = 2.5 min`. La API de la guía y la ejecución de la copia en el editor producen el mismo resultado de SimPy.

## Capacidad y objetivos operativos

El barrido replica el escenario guardado y cambia una sola capacidad. Las variaciones usan las mismas semillas y el mismo horizonte. La espera media y las completadas se presentan descriptivamente. Cuando el método de comparación aplica, el intervalo de rendimiento es puntual para cada contraste con la capacidad guardada. La clínica determinista dio `(14, 13 min)`, `(18, 0 min)` y `(18, 0 min)` para capacidades 1, 2 y 3, respectivamente.

Los objetivos usan límites inclusivos sobre las réplicas originales. Una condición conocida que falla hace incumplir la réplica. Si las condiciones conocidas se cumplen y la espera no está definida, la réplica queda indeterminada. La proporción usa `cumplen / (cumplen + incumplen)` y queda sin dato si el denominador es cero. Con al menos 10 réplicas estocásticas evaluables se usa un intervalo de Wilson bilateral del 95 % para ese escenario. El intervalo describe el experimento simulado y se calcula sobre los casos evaluables. Los casos deterministas o con muestras pequeñas conservan los conteos. [Método de Wilson de NIST](https://itl.nist.gov/div898/handbook/prc/section2/prc241.htm)

## Laboratorio público · FL-18 y FL-19

El [barrido de parámetros](evidence/LAB_SIMPY.md) establece los valores de cada sector. Se varía exclusivamente la capacidad de la etapa central entre 1 y 3 al comparar filas. Al seleccionar una estación cambia el foco del inspector y la cola observada. Un cambio de distribución, tiempo, intervalo u horizonte invalida la comparación completa.

El observador del cierre cuenta las entidades en servicio y en cola en todo el proceso antes de ejecutar los eventos en el horizonte. La suma debe ser igual a las pendientes. La traza se reconstruye para una estación y una configuración fija. En Manufactura, con tres puestos, el máximo en Control es 12 y el cierre es 11. El cambio de picos indica dónde investigar la congestión.

Para Servicios se contrasta el factorial de intervalos y servicios centrales fijos o exponenciales de igual media. La espera agrupa recorridos completados. Las medias de salidas y el desvío muestral del rendimiento describen réplicas. Las metas se verifican sobre cada turno, sin redondear. Se selecciona la menor capacidad evaluada con al menos 22 éxitos en 24 réplicas aleatorias o que cumpla en el único turno fijo. Una espera indefinida no cuenta como éxito. Wilson usa solo turnos evaluables y se muestra desde diez observaciones. La selección es exploratoria y no garantiza desempeño futuro ni minimiza costos.
