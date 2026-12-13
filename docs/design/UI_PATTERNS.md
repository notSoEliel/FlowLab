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

## Identidad En movimiento

Los valores comunes se definen en [brand.css](../../frontend/src/brand.css), después de las reglas base.

| Función | Valor | Regla de uso |
| --- | --- | --- |
| Fondo expresivo | #376ADE | Blanco para lectura. La variante inicial #4275ED se reserva para ilustraciones. |
| Tinta y superficies | #17243F, #F8F7F2, #E5EEFF | Texto oscuro, fondos marfil y azul suave. El blanco separa las tablas del resto del laboratorio. |
| Acciones | #2859C8, #FFD54A | Blanco sobre azul profundo y tinta sobre amarillo. Los enlaces y el foco conservan formas reconocibles. |
| Énfasis editorial | #FF936C | Paquetes y detalles, con contorno tinta. |
| Comparación | #214FC1, #AF3D13 | Base y alternativa sobre superficies claras. Identificar siempre las series con etiquetas o trazos. |
| Estado | #136246, #704600, #A22A43 | Éxito, atención y error con mensajes explícitos. |

En el laboratorio la barra de salidas representa la fracción completada sobre las llegadas admitidas. La utilización tiene escala propia de 0 a 100 %. La fila seleccionada usa peso, borde y etiqueta accesible. Los tiempos son constantes y la media excluye recorridos pendientes. Un empate de máximos muestra los nombres de las estaciones implicadas.

## Ilustración y movimiento

La ilustración narrativa emplea contornos redondeados de 4 unidades en un lienzo de 645 × 540. El engranaje y los paquetes completan su movimiento en menos de dos segundos. En las escenas espaciales se usa una proyección 2 a 1 y caras superior, izquierda y derecha. Los módulos de máquina, mostrador, persona, camión, archivo y paquete se comparten entre sectores. Las conexiones muestran el sentido de transporte. La animación conceptual dura 1,4 s y vuelve a activarse al cambiar de etapa o capacidad.

Con movimiento reducido, la figura está completa y el cambio de selección sigue siendo visible. El reloj y los controles de la demo conservan sus lecturas. Comprobar con teclado los tres pasos, los cinco sectores, el deslizador, la copia al editor y el reintento. Revisar a 320, 390, 1280 y 1440 px, también con textos largos. Medir carga inicial por separado de las simulaciones que comienzan al aproximarse a la sección.
