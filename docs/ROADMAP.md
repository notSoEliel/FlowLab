# Incrementos

| Orden | Hito | Salida verificable |
| --- | --- | --- |
| 1 | Fundaciones, motor y flujo manual | Las ediciones del canvas llegan al motor y los resultados observados coinciden con casos analíticos |
| 2 | Usuarios, proyectos, escenarios e historial | Dos usuarios no comparten acceso y los resultados se recuperan con su configuración original |
| 3 | Comparación y variabilidad | Dos escenarios versionados se comparan con unidades, semillas e incertidumbre explícitas |
| 4 | IA generativa del producto | Un proveedor real produce un borrador validado y explica resultados existentes sin cifras inventadas |
| 5 | Consolidación académica | Paquete comprobado, evidencia de desarrollo y demo de máximo 4 minutos y 5 láminas |

Las tareas de calidad se ejecutan por incremento. El resto del MVP mantiene la ruta manual y reproducible del primer incremento.

## Lista de mejoras de Intervalo

Este incremento parte del editor y de los borradores locales ya verificados. El objetivo es pasar de detectar un cuello de botella a inspeccionar la réplica y conservar sus datos.

- [x] **Diagnóstico por estación y réplica.** Elegir una estación y una réplica dentro de Resultados y ver su utilización, cola media y cola máxima.
- [x] **Cronología en proyectos propios.** Desde una ejecución guardada, consultar la cola real de la estación y réplica elegidas usando la configuración y semilla históricas. Probar compatibilidad, propiedad y estabilidad al editar después el escenario.
- [x] **Exportación de resultados.** Descargar CSV con métricas por réplica y estación, unidades y datos reproducibles.
- [x] **Revisión del recorrido.** Verificar el caso de Consulta con 14 atenciones completadas y una persona esperando al minuto 10, además de móvil, teclado y una captura del resultado real.
