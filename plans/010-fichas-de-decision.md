# 010 · Proyectos y fichas de decisión

**TODO** F24 y F25. **Depende de** 004, 005 y 009.

1. Prototipar dos entradas a un proyecto. La primera abre sobre el estado actual y la segunda sobre la última decisión fijada. Comparar cuál permite retomar una tarea pendiente, abrir la ejecución y recuperar la decisión con menos pasos. Usar datos reales de un proyecto ficticio en la revisión visual.
2. Presentar la última ejecución junto a la versión del escenario y su fecha. Si el usuario editó el escenario después, declarar esa diferencia y conservar el enlace de la ejecución original. Si todavía no hay ejecución, ofrecer abrir el modelo. Si no hay ficha fijada, ofrecer crear una desde Comparar.
3. Guardar una ficha con título, conclusión opcional, fecha e IDs autorizados de las dos ejecuciones. Recuperar el cálculo y la configuración histórica mediante los contratos de consulta actuales. Verificar que pertenezcan al mismo propietario y proyecto al crear, leer y fijar. Definir y probar antes de migrar qué estado muestra una ficha si se elimina una ejecución.
4. Extender la impresión A4 para incluir la ficha y su alcance. Mantener unidades, semillas, horizonte y texto de la decisión. La dirección privada de la ficha usa los permisos vigentes del proyecto.

**Aceptación.** Crear y fijar una ficha, recargar el proyecto, recuperar el mismo par sin volver a ejecutar, editar el escenario y comprobar que la ficha conserva el resultado histórico. Probar proyecto vacío, enlace abierto por otra cuenta, títulos largos e impresión A4. Revisar escritorio y móvil con teclado y capturas reales.

**Verificación.** Se comprobó la fijación y el aislamiento con PostgreSQL y la recuperación histórica en Chromium y WebKit. El PDF A4 incluye conclusión, cambios, gráfico, métricas y procedencia. Al eliminar una ejecución se conserva la conclusión y se indica la fuente ausente. [Evidencia](../docs/evidence/README.md#plan-010--ficha-de-decisión)
