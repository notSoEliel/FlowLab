# 011 · Portada y modo presentación

**TODO** F20 y F21. **Depende de** 001, 002 y 006.

1. Bocetar dos portadas de Intervalo. En una, la estación Consulta enlaza la ilustración a la demostración. En la otra, la traza doble aparece junto a la elección de capacidad. Probar 1440, 1280 y 390 px y elegir la versión donde se entienda mejor el experimento y la acción inicial.
2. Animar selección, llegada de datos, cambio de foco e intercambio entre vistas. Mantener un estado visible durante la espera. Las cifras y las colas usan la respuesta de SimPy. En movimiento reducido, conservar estados, controles y lectura. Medir tres cargas frías y comparar LCP y CLS con la portada actual bajo las mismas condiciones.
3. Añadir una entrada explícita al modo presentación de Comparar, con tres pasos seleccionables desde la misma URL. El primero enfoca el minuto de la primera espera en Consulta, el segundo muestra el cambio de uno a dos recursos y el tercero muestra el efecto con las dos trazas y la procedencia. El presentador controla el avance, el reloj, la pausa, los datos y la salida. Un enlace puede abrir cada momento sin cuenta.
4. Ensayar el recorrido a 1280 × 720. Incluir portada, clínica y una visita al editor si queda tiempo. Registrar duración y capturas de la ejecución real. Verificar navegación atrás, enlace directo, foco, pausa, Escape, lectura móvil y movimiento reducido. Repetir en Chromium y WebKit.

**Aceptación.** Proyectar el recorrido completo en menos de cuatro minutos. La cola de un recurso marca una persona al minuto 10 y la comparación conserva 13 y 0 min de espera media, con 14 y 18 completadas. Las transiciones conservan el foco, los rótulos son legibles a 1280 × 720 y la portada pasa la comprobación de rendimiento y lectura a 320 y 390 px.

**Verificación.** Los tres momentos se recorrieron con teclado y un único cursor en Chromium y WebKit. La gráfica completa cabe a 1280 × 720. La apertura directa a 390 px pasó con movimiento reducido. El ensayo automatizado y las respuestas originales se guardaron en material auxiliar. [Evidencia](../docs/evidence/README.md#plan-011--portada-y-modo-presentación)
