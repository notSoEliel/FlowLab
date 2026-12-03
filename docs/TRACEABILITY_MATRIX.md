# Trazabilidad

| Requisito | Módulo | Prueba o evidencia |
| --- | --- | --- |
| FL-01, FL-02 | Editor y `/api/simulations` | Pruebas del editor, flujo real Playwright, casos analíticos y reproducibilidad de Pytest |
| FL-03 | Motor y panel de resultados | Casos analíticos, comparación respuesta ↔ navegador y ejecución sin completadas |
| FL-04 | Estado de la ejecución | Prueba de integración de validación y estado recuperable |
| FL-09 | Estilos, canvas y controles | Pantallas a 1280, 1440 y 390 px, controles por teclado y axe |
| FL-05 | Cuenta, proyectos, escenarios e historial | `test_storage.py`, `projects.spec.ts`, migración de PostgreSQL y verificación del historial tras reiniciar los servicios |
| FL-07 | Comparación privada de ejecuciones guardadas | `test_comparison.py`, `test_storage.py` y `comparison.spec.ts`. Casos numéricos conocidos, paginación, propiedad de los datos y resultados en el navegador. |
| FL-06, FL-08 | IA del producto | Vinculación pendiente de implementación |
