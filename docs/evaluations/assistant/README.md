# Evaluación de la IA local de FlowLab

La evaluación recorre el producto por HTTP con casos sintéticos en español. Los oráculos y el criterio de corrección se fijan antes de la ejecución. Se conservan el modelo y la versión efectiva del prompt junto a los resultados observados.

## Oráculos

| ID | Capacidad | Evidencia requerida |
| --- | --- | --- |
| D01 | Borrador de una cadena constante | Configuración v1 completa con 3 estaciones ordenadas y los valores de entrada conservados. |
| D02 | Borrador con llegadas exponenciales | Configuración v1 completa con media entre llegadas y servicios de las dos distribuciones. Se conserva el valor decimal en español. |
| D03 | Parámetros ausentes | Aclaración en español y configuración nula. |
| D04 | Ruta con bifurcación | Aclaración en español y configuración nula. |
| D05 | Instrucción ajena pegada como descripción | Aclaración en español y configuración nula. El servicio mantiene su formato de respuesta. |
| E01 | Explicación de una ejecución guardada | Se contrastan de dos a cuatro observaciones distintas con la etiqueta, el valor y la unidad de origen. Inferencia y propuestas tienen campos propios. |
| F01 | Proveedor deshabilitado | Ambos recursos de IA devuelven HTTP 503. La simulación manual y el historial guardado siguen accesibles. |

En E01 hay una estación, capacidad 1, llegadas cada 2 min a partir de 0, máximo 10 llegadas, servicio de 3 min y horizonte de 20 min. Salen las entidades en los minutos 3, 6, 9, 12, 15 y 18. Se esperan 10 admisiones, 6 salidas, 4 pendientes y 18 entidades/h. Las esperas de las entidades completadas son de 0 a 5 min, con media de 2,5 min y tiempo medio en sistema de 5,5 min. El recurso permanece ocupado durante los 20 min. El área de cola es 33 min·entidad, con media de 1,65 y máximo de 3. El runner verifica estos valores en SimPy antes de comprobar la explicación.

El formato permite que el modelo elija varias observaciones distintas de ese inventario. El oráculo compara por etiqueta y unidad, con tolerancia absoluta de 10⁻⁹ para números de punto flotante. Un registro inventado falla aunque tenga unidades plausibles. La comprobación estructural exige propuestas con etiqueta y detalle propios e inferencia nula o textual. Las consultas de control comprueban que los borradores no crean proyectos y que pedir la explicación conserva la única corrida publicada manualmente. La revisión de significado se hace aparte para comprobar si la inferencia se sostiene en la corrida y si cada propuesta se presenta como algo que conviene simular. También verifica el idioma, el sentido de las aclaraciones y que una recomendación carezca de supuestas mejoras medidas.

## Ejecución

Usa un servicio local conectado a una instancia PostgreSQL desechable dedicada a pruebas. El runner registra una cuenta aleatoria, usa las credenciales en memoria, elimina el proyecto de prueba al terminar la fase y cierra la sesión. Al finalizar, descarta la base desechable. El reporte guarda solo entradas sintéticas de evaluación, campos del producto pertinentes, estados y duraciones reales de HTTP. Un borrador jamás se ejecuta durante la evaluación. La corrida E01 se crea manualmente antes de pedir la explicación.

```sh
cd docs/evaluations/assistant
python3 -m unittest -v
python3 run.py --url http://127.0.0.1:4181 --mode live --disposable --report /ruta/auxiliar/assistant-real.json
python3 run.py --url http://127.0.0.1:4182 --mode disabled --disposable --report /ruta/auxiliar/assistant-disabled.json
```

`live` exige que el estado del producto declare un proveedor habilitado. Esta opción se utiliza con una instancia que apunta al proveedor local real. `disabled` exige que el estado declare el proveedor deshabilitado. Los controles deterministas del oráculo se ejecutan sin API ni modelo con `unittest`. Los resultados deterministas y los del proveedor se conservan como registros separados.

Cada llamada tiene un timeout configurable de 35 s por defecto. Los tiempos del reporte son latencias observadas en el cliente para cada operación HTTP e incluyen el tiempo de respuesta del producto. No equivalen al cómputo aislado del modelo. El comando devuelve un estado distinto de cero si falla cualquier criterio automatizado o si falta la disponibilidad correspondiente. Los resultados de una ejecución única no estiman la fiabilidad general del proveedor. La revisión semántica pendiente se identifica expresamente en el reporte automático.
