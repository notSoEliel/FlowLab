# Trazabilidad

| Requisito | Módulo | Prueba o evidencia |
| --- | --- | --- |
| FL-01, FL-02 | Editor y `/api/simulations` | Pruebas del editor, flujo real Playwright, casos analíticos y reproducibilidad de Pytest |
| FL-03 | Motor y panel de resultados | Casos analíticos, comparación respuesta ↔ navegador y ejecución sin completadas |
| FL-04 | Estado de la ejecución | Prueba de integración de validación y estado recuperable |
| FL-09 | Estilos, canvas y controles | Pantallas a 1280, 1440 y 390 px, controles por teclado y axe |
| FL-05 | Cuenta, proyectos, escenarios e historial | `test_storage.py`, `projects.spec.ts`, migración de PostgreSQL y verificación del historial tras reiniciar los servicios |
| FL-07 | Comparación privada de ejecuciones guardadas | `test_comparison.py`, `test_storage.py` y `comparison.spec.ts`. Casos numéricos conocidos, paginación, propiedad de los datos y resultados en el navegador. |
| FL-06 | Borradores con IA local mediante MCP | `test_assistant.py`, `test_storage.py`, `assistant.spec.ts` y casos D01–D05 |
| FL-08 | Explicación basada en una ejecución privada | `test_storage.py`, caso E01 con oráculo analítico y recorrido Playwright con Ollama real |
| FL-10 | Demo pública, traza acotada de SimPy y copia temporal en el editor | Prueba analítica en `test_api.py`, recorrido y capturas de `intervalo.spec.ts`, verificación por teclado y reintento de red |
| FL-11 | Configuraciones históricas, diferencias e incertidumbre en Comparar | `test_storage.py`, `configurationChanges.test.ts` y `comparison.spec.ts`. Comparación tras editar el escenario, intervalos con réplicas y caso descriptivo |
| FL-12 | Navegación por escenario, biblioteca y borradores locales | `workspaceMemory.test.ts` y `editor-projects.spec.ts`: recarga, cierre de pestaña, dato incompleto, cambio de cuenta y proyecto, revisión obsoleta, escenario eliminado y almacenamiento bloqueado |
| FL-13 | Acciones de escenario en el editor y biblioteca | `editor-projects.spec.ts`: comprobación de las configuraciones originales, resultados SimPy de ambas ejecuciones y comparación |
| FL-14 | Inspector de Resultados, reproducción de cola privada e historial | `test_storage.py` y `diagnostic.spec.ts`: versión histórica, propiedad, discrepancias, selección de réplica y minuto 10 en la clínica |
| FL-15 | Descarga CSV en Resultados | `resultCsv.test.ts` y `diagnostic.spec.ts`: precisión, valores ausentes, protección de texto, archivo con métricas reales |
| FL-16 | ProcessLab, IndustryScene y processExamples | processExamples.test.ts recorre 135 configuraciones. movement.spec.ts prueba los cinco sectores con SimPy, reintento, selección y copia al editor. |
| FL-17 | Showcase, ProcessDiagram y ClinicPresentation | showcase.spec.ts comprueba dos ejecuciones reales, rechazo de una discrepancia de semilla, reintento, foco de teclado, móvil y salida. presentation.spec.ts cubre la demo corta. |
| FL-18 | Cierre de SimPy y escenarios diferenciados | [57 configuraciones](evidence/LAB_SIMPY.md), test_api.py y laboratory.spec.ts contrastan picos, cierres, capacidad y variabilidad. |
| FL-19 | Workbench, LaboratoryResults, LabTrace y labResults | laboratory.spec.ts verifica metas, patrones, trazas, edición, respuestas retrasadas y espera indefinida. |
| FL-20 | Laboratorio y recorridos clínicos | movement.spec.ts, laboratory.spec.ts, presentation.spec.ts y showcase.spec.ts cubren teclado, axe, movimiento reducido, recuperación y ambas demos. |
