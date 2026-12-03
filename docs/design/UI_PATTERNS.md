# Patrones de interfaz

La dirección visual y las alternativas exploradas están en [DESIGN.md](../../DESIGN.md). Las propiedades CSS de [styles.css](../../frontend/src/styles.css) contienen los valores de producción.

| Uso | Patrón |
| --- | --- |
| Selección de estación | Realce en el nodo y la misma estación en el inspector. El selector permite usar el editor con teclado y mantiene el orden de la cadena. |
| Acción principal | «Ejecutar simulación». Mientras se procesa la solicitud, el formulario evita ediciones concurrentes y se anuncia el estado de ejecución. |
| Error y recuperación | Mensaje de error y valores editables conservados. Cuando se modifica un modelo simulado, se solicita una nueva ejecución. |
| Indicador | Nombre, valor, unidad y ausencia explícita cuando el denominador es cero. La utilización usa la misma escala de 0 a 100 % en todas las estaciones. |
| Atención | Advertencia ámbar con texto que identifica la estación y explica el criterio. Usa texto junto al color. |
| Móvil | Tabla legible y con porcentaje visible. El porcentaje permanece al retirar la barra cuando el ancho es limitado. Los resultados siguen un orden de lectura independiente del lienzo. |
| Teclado | Salto al modelo, foco visible y orden natural. Las operaciones de estación tienen un control accesible por teclado. |
| Movimiento y compatibilidad | Transiciones breves y reducción de movimiento cuando la persona lo pide. Baseline Widely Available con controles HTML nativos. |
