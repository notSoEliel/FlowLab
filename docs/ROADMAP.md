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

## Próximas mejoras del sitio

[Planes, dependencias y estado de ejecución](../plans/README.md).

Punto de partida `2989d92`. Revisé en Chromium la portada, la demo y el editor a 1440 px, además de la portada a 390 px. La portada ya tiene una imagen con identidad propia, la demo muestra el proceso y el editor tiene un inspector. El siguiente salto consiste en hacer que las tres superficies compartan una forma reconocible de mostrar cómo cambia un proceso. La comparación actual ya conserva los parámetros originales, las diferencias y la procedencia de los datos. Esa base permite construir una vista de decisión.

La variante **Intervalo** sigue como dirección visual. La portada puede usar una composición editorial amplia, el editor necesita densidad y espacio para el diagrama, y Comparar merece el mayor contraste visual. Los tres comparten la línea del proceso, la tipografía de cifras y las etiquetas de estación. Se explorarán dos composiciones internas de la misma variante antes de elegir el tratamiento de portada y comparación.

| Recorrido | Hoy | Con la mejora |
| --- | --- | --- |
| Primera visita | Portada → Demo → ejecutar una capacidad → ejecutar la otra → comparación | Portada → cambiar capacidad y ver la primera diferencia → abrir la demo en esa configuración → comparar con un solo reloj |
| Trabajo propio | Proyectos → continuar → editar → ejecutar → buscar resultados | Proyectos → retomar el último escenario → seleccionar una estación en el diagrama → probar el cambio → abrir la comparación desde el resultado |
| Sustentación | Controles, resultados y cola se consultan en vistas y secciones distintas | Comparar reúne el ajuste, los dos recorridos sincronizados y el efecto. La demo y el editor aportan el contexto y permiten repetir el experimento |

### Prioridad 0 · Recorrido principal

- [x] **Portada que se pueda probar.** Sobre la composición editorial de Intervalo, integrar un control de uno o dos recursos en la clínica. Mantener una visual fija durante la carga, mostrar la lectura cuando responda SimPy y conservar la capacidad elegida al abrir la demo. Desde el primer bloque se puede probar el caso o abrir el editor. `IntervaloPublic.tsx`, `intervalo-public.css`.
- [x] **Cola visible en el diagrama de la clínica.** Sincronizar la cantidad frente a Consulta con el cursor y el gráfico escalonado. Mostrar los cambios registrados como cantidades agregadas en la estación y ofrecer reproducción, pausa y salto al primer instante de espera. A un recurso, en el minuto 10 aparece una persona. A dos recursos, la cola de Consulta queda en cero durante el caso. `IntervaloPublic.tsx`, `ClinicReplay.tsx`.
- [x] **Comparación como pantalla principal de la sustentación.** Mostrar el cambio de 1 a 2 recursos en Consulta, 13 a 0 minutos de espera promedio de las atenciones completadas y 14 a 18 atenciones completadas. Las dos curvas de cola usan la misma escala y un cursor común. La vista se entiende a 390 px y es legible al proyectarla a 1280 px. `IntervaloPublic.tsx`, `ClinicReplay.tsx`, `ComparisonReport.tsx`.
- [x] **Continuidad entre portada, demo y editor.** Abrir la configuración elegida desde la comparación con la estación intervenida seleccionada. Volver a la comparación mediante la navegación del navegador conserva el trabajo actual y devuelve el foco a un punto útil. Revisar enlaces, selector y CTA con teclado. `App.tsx`, `navigation.tsx`, `IntervaloPublic.tsx`.
- [x] **Movimiento con una función clara.** Animar los cambios de capacidad, selección de estación, cambios de cola y apertura de paneles. Probar transiciones entre vistas solo donde permitan seguir el mismo elemento. Con movimiento reducido se muestran los estados finales y el cursor manual. La navegación funciona con y sin soporte de View Transitions. [Modern Web Guidance](https://developer.chrome.com/docs/modern-web-guidance)
- [x] **Ensayo y evidencia del recorrido.** Cronometrar el recorrido real de hasta cuatro minutos, con entrada, cambio, evidencia y regreso al editor. Capturar antes y después en condiciones equivalentes. Guardar originales en material auxiliar y documentar qué cifras se mostraron y de qué ejecución salieron.

### Prioridad 1 · Editor, proyectos y análisis

- [x] **Inspector y diagrama sincronizados.** Comparar una composición con inspector lateral fijo y otra con inspector que se abre al seleccionar. Elegir la que conserve mayor superficie útil a 1280 px. Al elegir una estación desde un nodo, un campo con error o la lista, mostrarla seleccionada y accesible en el inspector. En móvil, ofrecer el orden de estaciones y controles en una lista. `ProcessDiagram.tsx`, `App.tsx`, `editor-workshop.css`.
- [x] **Reordenar y deshacer sin perder el hilo.** Ofrecer arrastre en escritorio con vista previa de destino y conservar los botones de reordenamiento para teclado. Deshacer y rehacer cambian solo la edición del modelo, conservan la estación seleccionada y producen el mismo orden en la simulación. Verificar cadenas de 1, 3 y 12 estaciones, más recuperación del borrador. `ProcessDiagram.tsx`, `App.tsx`, `useEditorRecovery.ts`.
- [x] **Parámetros visibles y errores accionables.** Resumir horizonte, llegadas y réplicas junto a Ejecutar. Ofrecer un enlace a cada campo inválido y dejar visibles la unidad, la distribución y el valor actual. Distinguir borrador, versión guardada y resultados de una versión anterior mediante texto y estilo. `App.tsx`, `fields.tsx`.
- [x] **Biblioteca para retomar y encontrar.** Dar el primer lugar a Continuar trabajo y mostrar una vista previa del proceso cuando el usuario abra un proyecto. Añadir búsqueda de proyectos, orden por apertura o edición y estado sin coincidencias. Verificar biblioteca vacía, una lista de más de 20 proyectos y cambio de cuenta con los mismos nombres. `ProjectLibrary.tsx`, `workspaceMemory.ts`.
- [x] **Historial que lleva a una comparación.** Identificar cada ejecución con nombre de escenario, fecha, horizonte y réplicas. Elegir Base y Alternativa desde el historial o desde un resultado individual. Mostrar la pareja activa antes de comparar y conservar los identificadores al recargar una ruta privada. `ProjectLibrary.tsx`, `RunComparison.tsx`, `navigation.tsx`.
- [x] **Resultados que llevan a la causa.** Seleccionar una estación desde su indicador de utilización o cola y abrir el inspector en esa estación. Añadir saltos a la primera espera y al pico observado. En una ejecución guardada, la tabla de cambios y el gráfico reflejan la misma réplica. `Results.tsx`, `ResultInspector.tsx`, `ClinicReplay.tsx`.
- [x] **Comparación privada con evidencia común.** Reutilizar el par de colas cuando ambas ejecuciones tengan la misma estación histórica. Indicar qué réplicas se muestran. En horizontes distintos, identificar el tramo común y el cierre de cada serie. Ante un intervalo de rendimiento no disponible, conservar la explicación descriptiva y las unidades. `RunComparison.tsx`, `ComparisonReport.tsx`, `workspaceApi.ts`.
- [x] **Asistente más fácil de revisar.** Antes de aplicar la propuesta de IA, mostrar diferencias frente al modelo actual por estación y parámetro. Desde una explicación, abrir la métrica o estación citada. Probar un prompt ambiguo, una propuesta válida y un fallo del proveedor con el flujo manual disponible. `Assistant.tsx`, `configurationChanges.ts`, `Results.tsx`.
- [x] **Ejemplos verificables para aprender.** Añadir a la clínica un caso lineal breve de logística con un cuello de botella diferente. Empaquetar cada ejemplo con su pregunta, una configuración y una comprobación analítica de un resultado. Poder abrirlo como copia desde la guía de uso. `IntervaloPublic.tsx`, `simulation.ts`, `docs/SIMULATION_SPEC.md`.
- [x] **Exportación visual del análisis.** Preparar vista de impresión de una comparación con título, cambios de configuración, gráfica, unidades, semillas y alcance de la inferencia. Revisar en A4 con nombres largos y saltos de página. Mantener la descarga CSV existente para los datos numéricos. `ComparisonReport.tsx`, `comparison.css`.

### Prioridad 2 · Experimentos que amplían el producto

- [ ] **Explorar la sensibilidad a la capacidad.** Probar una serie acotada de capacidades para una estación y mostrar en una sola gráfica el intercambio entre espera, salidas y recursos. Definir el presupuesto de simulación y las reglas estadísticas antes de habilitar el barrido en proyectos propios.
- [ ] **Evaluar objetivos operativos.** Permitir que el analista declare un límite de espera o una meta de salidas antes de comparar. Mostrar qué alternativas cumplen el objetivo medido, con resultados por réplica y su incertidumbre cuando proceda. Evitar inferir costos que el modelo no contiene.
- [ ] **Probar el intercambio de modelos.** Explorar exportación e importación del JSON de configuración, con previsualización editable, validación y creación de un escenario nuevo. Comprobar la ida y vuelta con misma semilla y los mismos resultados.

### Siguiente ronda · Diseño y flujo de trabajo de Intervalo

- [ ] **F20 · Comparación proyectable.** Añadir un modo presentación con tres momentos recorribles por teclado. Localizar la cola, intervenir Consulta y leer el efecto. Conservar el minuto al alternar las vistas y ofrecer salida por Escape. Ensayar a 1280 × 720 con datos reales y una entrada que pueda abrirse directamente.
- [ ] **F21 · Una portada que cuente el caso en movimiento.** Dar continuidad visual entre la ilustración, Consulta y las dos trayectorias de cola. Usar transiciones breves al cambiar capacidad y al pasar a la demo. Comparar dos composiciones y conservar la lectura completa con movimiento reducido. Medir LCP y CLS frente a la portada actual.
- [ ] **F22 · Banco de pruebas en el editor.** Permitir revisar un ajuste de capacidad como prueba temporal y abrir su comparación desde el mismo modelo. La configuración guardada y el borrador se conservan. Probar cancelar, revertir y guardar deliberadamente como alternativa.
- [ ] **F23 · Atajos y navegación del lienzo.** Incorporar «encuadrar proceso», búsqueda de estación y una paleta de acciones que se pueda ignorar si se prefieren los controles visibles. Verificar foco, texto escrito en formularios y modelos de 3 y 12 estaciones.
- [ ] **F24 · Inicio de proyecto orientado a decisiones.** Mostrar el proceso, su última ejecución y una comparación fijada por el usuario. Desde la misma vista se puede volver al borrador, reproducir la decisión o abrir el historial. Explicar cuándo cambió la configuración después de ejecutar y comprobar el aislamiento entre cuentas.
- [ ] **F25 · Ficha de decisión que se pueda reproducir.** A partir de un par real, permitir guardar una conclusión escrita por el usuario y los IDs de las ejecuciones que la respaldan. La ficha abre el par original y alimenta una vista de impresión con cambio, efecto, horizonte, semillas y límites del experimento. Verificar que editar el modelo después no modifica la ficha histórica.

### Comprobación por incremento

- [ ] **Antes y después por pantalla.** Registrar las capturas reales de portada, demo, editor, proyectos, resultados y comparación en escritorio a 1440 y 1280 px. Revisar los recorridos correspondientes a 390 px y el desbordamiento a 320 px. Conservar las tomas originales en la carpeta auxiliar.
- [ ] **Teclado y accesibilidad.** Completar la demo y la edición de una estación sin ratón. Comprobar foco al navegar, estados de error y recuperación, reproducción con pausa y movimiento reducido. Ejecutar axe en las vistas afectadas, además de la comprobación manual.
- [ ] **Tiempo de carga y respuesta.** Tomar una línea base de portada y editor con el mismo perfil, equipo y red. Revisar mediana de LCP y CLS en tres cargas frías, peso de los recursos iniciales y fluidez al mover el cursor con una traza larga. Cargar el editor y la comparación cuando corresponda al recorrido.
- [ ] **Regresión y procedencia.** Ejecutar `npm --prefix frontend run lint`, `npm --prefix frontend run test`, `npm --prefix frontend run build` y `npm run test:e2e`. Si cambia la API, ejecutar Ruff y Pytest con PostgreSQL desechable. Validar en Chromium y WebKit el tramo nuevo, y comprobar que los datos visibles coincidan con la ejecución guardada o la respuesta de la demo.

**Orden de trabajo.** Cerrar la revisión del asistente, los ejemplos, los experimentos y el intercambio de modelos. En la siguiente ronda, priorizar el editor y la ficha de proyecto. Completar el recorrido visual de sustentación con evidencia y medir el conjunto antes de marcarlo como terminado.

AnyLogic muestra el estado de las colas en el propio proceso, Simul8 presenta la base junto con sus alternativas y FlexSim ofrece vistas por réplica. Son referencias de interacción para llevar al lenguaje visual de Intervalo. [AnyLogic](https://anylogic.help/online/tutorials/bank-office/1-creating-simple-model.html) · [Simul8](https://www.simul8.com/support/help/doku.php?id=features%3AExperiment_Builder) · [FlexSim](https://docs.flexsim.com/en/24.0/Reference/Tools/PerformanceMeasureResults/PerformanceMeasuresResults.html)
