# 009 · Banco de pruebas y navegación del editor

**TODO** F22 y F23. **Depende de** 003, 007 y 008. **Primera pantalla de la siguiente ronda.**

1. Comparar dos composiciones de Intervalo a 1280 px. En una, la prueba temporal ocupa el inspector. En la otra, se abre debajo del lienzo y deja visible la configuración. Medir área útil y comprobar que base, edición actual y prueba se distinguen por texto y posición.
2. Permitir elegir una estación y un cambio temporal de capacidad. Usar el barrido acotado cuando la base sea la versión guardada y el simulador manual validado cuando la base sea un borrador. Fijar la configuración de las dos pruebas y reutilizar sus resultados para mostrar el efecto en espera, completadas y capacidad. Si cambia el borrador después, indicar de qué instantánea provienen las cifras.
3. Mantener la edición actual intacta al cancelar, fallar, volver desde la comparación o cerrar el panel. La opción de conservar la prueba como alternativa utiliza el flujo existente y pide nombre y confirmación.
4. Incorporar encuadre y búsqueda por nombre de estación dentro del editor. Añadir una paleta pequeña para ir a una estación, encuadrar y abrir la prueba. La apertura por teclado ignora campos editables. Mantener las acciones visibles y enfocar el nodo o control al cerrar.

**Aceptación.** Reproducir el cambio de Consulta sobre una copia de la clínica, comprobar que el inspector sigue identificando base y prueba al volver y guardar solo al confirmarlo. Repetir con un borrador editado, una estación con nombre duplicado, 12 estaciones, teclado y movimiento reducido. Registrar captura a 1440 y 1280 px y probar que la lista móvil mantiene la edición básica.

**Verificación.** Los recorridos de Chromium y WebKit cubrieron ambos orígenes, confirmación de guardado, búsqueda de dos estaciones con el mismo nombre y selección de la duodécima. Se inspeccionó el panel en escritorio y se comprobó el caso móvil con axe. [Evidencia](../docs/evidence/README.md#plan-009--pruebas-temporales-y-búsqueda)
