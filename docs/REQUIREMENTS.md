# Requisitos y criterios de aceptación

| ID | Historia | Criterio verificable | Alcance |
| --- | --- | --- | --- |
| FL-01 | Como analista, preparo una cadena de estaciones y cambio su capacidad y tiempos. | El editor abre un ejemplo, permite agregar, quitar y ordenar estaciones. Envía la cadena en el mismo orden y avisa sobre parámetros inválidos. | Incremento 1 |
| FL-02 | Como analista, ejecuto una simulación reproducible. | Edito llegadas, horizonte, semilla y replicaciones. La API procesa el modelo únicamente tras validarlo. Patrones deterministas coinciden con cálculos manuales y la misma solicitud reproduce la respuesta. | Incremento 1 |
| FL-03 | Como analista, identifico dónde se acumula trabajo. | Se muestran entidades admitidas o contabilizadas, completadas y pendientes, tasas, tiempos y métricas de cada estación con unidades. Un caso sin completadas muestra métricas indefinidas y una ejecución sin réplicas adicionales muestra la variabilidad como no disponible. | Incremento 1 |
| FL-04 | Como analista, puedo recuperar el control ante una solicitud fallida. | Se muestra un error legible. Cambiar el modelo evita mostrar como vigente un resultado anterior. | Incremento 1 |
| FL-05 | Como analista, recupero proyectos y simulaciones privadas. | Cada cuenta puede crear, renombrar y borrar proyectos y escenarios privados. Otro usuario recibe 404 para cualquier recurso ajeno. Una ejecución se recupera después de cerrar sesión o reiniciar la aplicación, con versión, semilla y configuración inmutables. | Incremento 2 |
| FL-06 | Como analista, propongo un modelo con lenguaje natural. | La salida pasa las mismas validaciones, se muestra editable y requiere confirmación del usuario. Un fallo de proveedor no interrumpe la simulación manual. | IA del producto |
| FL-07 | Como analista, comparo alternativas. | Se eligen dos ejecuciones versionadas del mismo proyecto y se comparan métricas con unidades y diferencias. Se muestran semillas, horizonte e incertidumbre del rendimiento cuando procede. Los resultados sin inferencia indican el motivo. | Incremento 3 |
| FL-08 | Como analista, interpreto resultados con ayuda de IA. | La explicación distingue observaciones calculadas, inferencias y propuestas pendientes de validar. El análisis cita las métricas de origen. | IA del producto |
| FL-09 | Como analista, puedo usar los controles y leer resultados con teclado o pantalla pequeña. | Foco visible, campos etiquetados, estado anunciado y resultados legibles a 390 px. Se evalúan también 1280 y 1440 px. | Transversal |
