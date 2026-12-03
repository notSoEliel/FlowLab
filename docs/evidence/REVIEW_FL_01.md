# Revisión local de integración · FL-01 a FL-04

La rama `feature/fl-01-workspace-simulation` integra los requisitos, el motor, el editor y la verificación en Docker. Esta revisión y el merge local documentan la integración equivalente al PR del primer incremento.

| Hallazgo | Decisión | Verificación |
| --- | --- | --- |
| El reloj binario adelanta eventos nominalmente empatados con el corte | Usar tiempos decimales durante la ejecución, con conversión en las métricas devueltas | Caso de 0,1 min con cortes de 0,8 y 1,0 min. El revisor contrastó 160 casos con un oráculo independiente. |
| La tabla móvil recortaba la última columna | Reducir elementos decorativos y reservar ancho a las etiquetas con estilos responsivos | Pruebas sin desbordamiento, inspección de capturas y resultados a 390 y 320 px. |
| React Flow 13 emitía una advertencia del compilador de React | Usar React Flow 12.12.1. Se conserva el editor y se reduce el JavaScript transferido | Build y pruebas de flujo con dos navegadores. |
| SonarQube señaló el foco de una región no interactiva | Quitar el foco adicional de la tabla al garantizar que todos sus indicadores caben en las vistas pequeñas | Verificación de render, foco de salto y auditoría axe. |
| SonarQube señaló el PRNG de simulación | Conservar la semilla reproducible para el análisis y reservar generadores criptográficos para seguridad | Pruebas de repetición con semillas registradas. El hallazgo sigue visible. |
