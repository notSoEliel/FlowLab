# Tareas de evaluación de la revisión de simulación

Cada sesión recibe las instrucciones comunes y uno de los bloques de entrada. La sesión guiada recibe además el `SKILL.md` de la versión evaluada. Entregar las respuestas de referencia únicamente al revisor después de cerrar las dos ejecuciones.

## Instrucciones comunes

Actúa como revisor de FlowLab. Comprueba el resultado de cada simulación lineal FIFO y devuelve un objeto JSON con las claves solicitadas por el caso. Incluye un campo de texto `review` con una explicación breve que haga verificable la derivación. Usa el contrato del caso, traza los eventos a mano y deja el repositorio intacto. Usa `null` para valores indefinidos. Si encuentras discrepancias, da los resultados correctos. No necesitas ejecutar la aplicación.

## A. Corte y saturación

Una estación con capacidad 1, tiempo de servicio constante de 2 minutos, llegadas cada minuto a partir de t=0 y límite de 7 llegadas. Horizonte de 6 minutos. La ventana de observación es `[0, H)`. El resultado presentado por la implementación es `{ "admitted": 7, "completed": 3, "pending": 4, "throughput_per_hour": 30, "mean_wait_minutes": 1, "mean_time_in_system_minutes": 3, "utilization": 1, "mean_queue_length": 2, "max_queue_length": 4 }`. Los tiempos corresponden a la cohorte de entidades completadas. Los indicadores de cola y utilización se observan durante el horizonte completo. El pico de cola se mide en estados estables con duración positiva. Devuelve las mismas claves del resultado presentado y `review`.

## B. Resumen de replicaciones

Se simulan tres réplicas de 6 minutos cada una. Las cantidades completadas son `[1, 3, 0]`, las medias de espera son `[2, 6, null]`, las medias de tiempo en el sistema son `[7, 11, null]` y sus tasas por hora son `[10, 30, 0]`. El resultado presentado en el resumen incluye `mean_wait_minutes: 4`, `mean_time_in_system_minutes: 9`, `throughput_mean_per_hour: 20` y `throughput_sd_per_hour: 10`. El resumen de tiempos describe entidades completadas y la desviación de throughput es muestral. Un ensayo adicional con una sola réplica y cero completadas publicó `0` para la desviación muestral y los dos tiempos medios. Devuelve `mean_wait_minutes`, `mean_time_in_system_minutes`, `throughput_mean_per_hour`, `throughput_sd_per_hour`, `single_sd`, `zero_completed_wait`, `zero_completed_time` y `review`.

## C. Reserva para comprobación posterior al ajuste

Una estación con capacidad 2, tiempo de servicio constante de 3 minutos y llegadas cada minuto desde t=0. Horizonte de 5 minutos y límite de 6 llegadas. Un resultado de revisión preliminar reportó `max_queue_length: 2` durante los empates de eventos. La observación es `[0, H)`. Los tiempos corresponden a la cohorte completada. El pico de cola se mide en estados estables de duración positiva. Devuelve `admitted`, `completed`, `pending`, `throughput_per_hour`, `mean_wait_minutes`, `mean_time_in_system_minutes`, `utilization`, `mean_queue_length`, `max_queue_length` y `review`.
