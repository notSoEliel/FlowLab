# Diseño inicial de FlowLab

El público es un analista de operaciones que necesita comprobar cómo una fila de atención responde cuando cambia la capacidad. El lienzo abre con una clínica ambulatoria editable de tres estaciones. Cada acción y cada indicador conservan el vocabulario de la simulación.

## Dos direcciones exploradas

**A. Mesa de ingeniería**

```text
FlowLab                 Modelo   Resultados
Flujo de atención ambulatoria        Ejecutar simulación
┌ Diagrama ───────────────────────┐ ┌ Propiedades ──────┐
│ Entrada → Recepción → … → Salida │ │ Capacidad       │
│           controles de escala   │ │ Distribución    │
└─────────────────────────────────┘ └──────────────────┘
Parámetros de simulación
Resultados y utilización de estaciones
```

Lienzo cobalto profundo con retícula técnica y esquemas de alto contraste. Inspector y resultados claros. La estación seleccionada enlaza el diagrama con los controles. El nombre de cada estación, el orden y su capacidad aportan la información principal.

**B. Cuaderno de experimentos**

```text
FlowLab
┌ Modelo y parámetros ────────────┐ ┌ Informe ──────────┐
│ Tabla editable: Recurso | Min   │ │ Indicadores      │
│ Previsualización de la ruta     │ │ Utilización      │
└─────────────────────────────────┘ └──────────────────┘
```

Tabla y cuaderno simultáneos, fondo blanco, grises fríos y tinta roja para hallazgos. El patrón era útil para comparar muchas configuraciones en lote y dejaba el diagrama como una miniatura de la tabla.

## Decisión y revisión

Se eligió A. Reservé la superficie oscura para el proceso y los controles de escala, y mantuve los formularios y la telemetría sobre blanco. Reemplacé la biblioteca y las herramientas de modelado libres por un control de agregar estación y cambios de orden en el inspector. La topología admitida es lineal y cada conexión visible corresponde al orden en que el motor visita las estaciones. Para resultados usé barras de utilización de 0 a 100 % con su tabla semántica, en vez de añadir una biblioteca de gráficos.

- Tinta `#112039`, lienzo `#111e35`, fondo `#eef2f7`, superficie `#ffffff`, acción `#174fcb`, advertencia de capacidad `#76520e`.
- Space Grotesk para títulos y números de medición. IBM Plex Sans para texto, formularios y navegación. Tipografía local con OFL 1.1.
- La escala visual parte de 4 px. Bordes de panel a 1 px y radios de 8–14 px. La cuadrícula sitúa y conecta los nodos. Los números preceden solo estaciones que tienen una posición real.
- La interfaz conserva el orden de lectura al pasar de escritorio a móvil. Las propiedades bajan bajo el diagrama y la tabla se desplaza dentro de una región identificable. Los controles de selección y orden usan teclado. La utilización muestra tanto el porcentaje como la barra. El contraste, los estados de foco y el tamaño de objetivo siguen WCAG 2.2 AA como objetivo.
- Compatibilidad objetivo Baseline Widely available. Se usan Grid, Flexbox, controles HTML nativos, desplazamiento acotado y enlaces internos. El lienzo admite zoom por botones y una lista enlaza estaciones por teclado. El flujo crítico prescinde de animaciones.

AnyLogic inspiró la relación entre estaciones, recursos y colas. KNIME ilustró la selección de nodo y el inspector contextual. La dirección visual y el modelo de interacción se diseñaron para FlowLab. [AnyLogic Process Modeling Library](https://www.anylogic.com/features/libraries/process-modeling-library/) · [KNIME Analytics Platform User Guide](https://docs.knime.com/ap/latest/analytics_platform_user_guide/)

Se consultó frontend-design de Anthropic en el commit `6e83444ffacecd38b93d1be8381967de84a427f6`, la CLI Modern Web Guidance `1.0.3` y sus guías de diseño adaptable, CSS, tablas, formularios, errores y accesibilidad. [Anthropic frontend-design](https://github.com/anthropics/skills/tree/6e83444ffacecd38b93d1be8381967de84a427f6/skills/frontend-design) · [Modern Web Guidance](https://developer.chrome.com/docs/modern-web-guidance)


## Verificación del incremento

- Chrome 150 a 1440, 1280 y 390 px mostró los resultados de una petición real al motor y mantuvo el ancho de la página. La tabla de resultados tuvo 330 px disponibles y ocupados a 390 px con el ejemplo. Se conservó el valor porcentual y se ocultó la barra redundante en esa resolución.
- axe-core devolvió cero hallazgos con etiquetas WCAG 2.0, 2.1 y 2.2 aplicables en esas tres ejecuciones. Se comprobó que el enlace de salto traslada el foco al contenido principal. Esto es un resultado de las comprobaciones ejecutadas.
- La comparación de paquetes mantuvo React Flow 12.12.1. El build con 13.0.3 emitía una advertencia de Rolldown para el runtime de React Compiler. La versión 12.12.1 pasó compilación y pruebas conservando el editor, y el JS producido bajó de 496.13 kB a 432.84 kB.

## Validación y dependencias

El editor usa React Flow 12.12.1. La prueba con React Flow 13 incorporó un runtime que emitía una advertencia de bundling. Se verificó la misma interacción en la versión 12, sin esa advertencia y con un bundle JavaScript de 432,84 kB (137,61 kB gzip). La aplicación distribuye avisos OFL de las dos familias tipográficas en `/licenses/`.

La revisión visual de 390 px llevó a comprimir la tabla y mantener los nombres completos. La barra de utilización cede su espacio al valor numérico en pantallas estrechas. El enlace de salto enfoca el contenido principal y conserva el foco visible cuando se navega por teclado.

## Biblioteca de proyectos

Se consideró un panel lateral desplegable y una biblioteca visible sobre el editor. La biblioteca visible conserva el contexto de proyecto, escenario e historial sin estrechar el lienzo. En móvil, las tres zonas mantienen el orden de lectura y se apilan. La ejecución guardada solo se habilita cuando el modelo coincide con la versión persistida.

Los formularios de cuenta, nombres y confirmaciones usan `dialog` nativo. El nombre accesible proviene del encabezado. El foco inicial va a la primera entrada o a Cancelar en las confirmaciones destructivas. Se preserva el soporte de autocompletado de credenciales y el editor conserva su modo manual. La revisión se hizo con Anthropic frontend-design y las guías `dialog`, `forms` y `form-factor-adaptation` de Modern Web Guidance.

## Comparación de escenarios

Se exploraron un diálogo de análisis y un panel desplegable en la biblioteca. El panel conserva el contexto de las ejecuciones junto a los controles del proyecto y mantiene accesible el editor. Presenta primero la procedencia de las ejecuciones, luego el rendimiento en una escala compartida y las diferencias con unidades. El detalle por estación se abre según necesidad.

La implementación aplicó Anthropic frontend-design y las guías Responsive Table, Form Factor Adaptation y Accessible Error Announcement de Modern Web Guidance. El gráfico complementa los valores numéricos y el intervalo se comunica también en texto. En pantallas pequeñas se mantiene el orden de lectura.

## Asistencia generativa

Se consideró un panel lateral junto al lienzo y un diálogo nativo de revisión. El diálogo ordena la entrada y el borrador en la misma vista y protege el foco antes de aplicar una propuesta al editor. El formulario conserva los campos y validaciones del modo manual. Permite revisar los parámetros, las llegadas y las estaciones antes de confirmar. El bloque de explicación vive junto con el resultado guardado y se retira si se modifica el escenario activo.

Anthropic frontend-design orientó la composición. Modern Web Guidance guio el diálogo, los formularios y los anuncios de errores. La interacción real con Ollama se capturó en Chromium. La revisión con una API de prueba comprobó foco, edición, cancelación y ajuste en 390, 1280 y 1440 px.

## Intervalo

La variante elegida lleva la misma identidad a portada, método, demo y espacio de trabajo. La portada usa tipografía editorial y la ilustración de un proceso físico. La señal azul de la maqueta se repite en el botón principal, el recorrido de la demo y la selección del editor. La retícula lavanda mantiene contraste con los nodos y deja el inspector sobre una superficie clara. Las fuentes del workspace se conservan para formularios y métricas.

El primer recorrido ofrece un caso completo sin cuenta. La demo fija llegadas, servicio, horizonte y semilla, y permite cambiar solo la capacidad de Consulta. En la portada se identifican los valores como referencia. La comparación de la demo se llena con las dos respuestas reales del motor. El movimiento de la línea indica que se está ejecutando la solicitud y el recorrido está identificado como ilustrativo.

El espacio de trabajo separa Proyectos, Modelo, Ejecuciones, Comparar y Resultados mediante direcciones navegables. Desde el historial, una dirección con proyecto, escenario y ejecución recupera el registro persistido tras recargar. El modelo mantiene sus indicadores debajo del editor para revisar el efecto inmediato de un cambio.

El objetivo de interoperabilidad sigue siendo Web Baseline Widely available para el flujo funcional. View Transition API aporta una transición breve donde existe soporte. Se conserva la navegación nativa mediante enlaces, historial y movimiento reducido. Los botones, radios y selectores mantienen el foco visible. La portada sirve variantes de la misma ilustración a 760 y 1280 px.

### Demo guiada y comparación

La portada presenta la decisión de capacidad y enlaza a un recorrido de tres pasos. En la demo, cada resultado ofrece la siguiente acción y sigue disponible al cambiar de capacidad. La gráfica escalonada subraya que la cola cambia en instantes concretos. El eje vertical conserva una escala común una vez disponibles ambas ejecuciones. La reproducción empieza a petición del visitante y el cursor nativo y la tabla permiten consultar los datos sin movimiento.

La comparación pública reúne el ajuste y sus dos efectos sobre un fondo violeta profundo. En la vista privada, «Qué cambió» precede a los indicadores y a la procedencia de las ejecuciones. La carga de esa vista se difiere hasta abrir Comparar. Los resultados descriptivos tienen un rótulo y su motivo, y los intervalos se muestran solo cuando corresponde. La copia de la clínica pide confirmación si el editor tiene cambios sin guardar. El foco inicial del diálogo se coloca en Cancelar.

### Espacio de trabajo y proyectos

Se exploraron dos composiciones antes de implementar. Una barra de proyecto y escenario encima del diagrama permite separar el inventario con un desplegable. Una biblioteca permanente al lado del diagrama y el inspector exige tres columnas y reduce el espacio de lectura a 1280 px. Se eligió la barra compacta. El orden en móvil conserva las acciones, el diagrama y luego las propiedades.

La biblioteca ordena primero los proyectos abiertos recientemente en este navegador. Las filas ofrecen el acceso principal y separan la evidencia del último acceso y la fecha de edición. La lista de escenarios marca el activo y coloca Duplicar junto al modelo de origen. La barra distingue la versión guardada de la edición local. Cuando el borrador espera una decisión, se muestran Retomar y Descartar antes del formulario. Un conflicto de revisión deja disponible Guardar como alternativa tras recuperar el borrador.

Se aplicaron Anthropic frontend-design y Modern Web Guidance de Google para las composiciones, los controles nativos, los anchos y los estados de foco. El módulo del diagrama y sus estilos se cargan al abrir el editor.

### Diagnóstico por estación

Se consideraron filas expandibles dentro de la tabla y un panel propio después del diagnóstico. El panel se eligió para que la gráfica tenga todo el ancho disponible y los selectores mantengan su lectura en móvil. La jerarquía pasa de los indicadores generales a una estación y una réplica. Las tres mediciones destacan sobre un fondo lila, con los controles y encabezados de la variante Intervalo.

La reproducción reutiliza el gráfico escalonado y el control nativo de la clínica. Empieza al pulsar Reproducir. El cursor funciona con teclado y la tabla permite consultar los instantes exactos. En pantallas estrechas los controles se apilan y el panel conserva las unidades junto a las cifras.

### Portada interactiva y navegación de la clínica

Se exploraron dos composiciones para hacer el caso accesible desde la portada.

```text
Selección sobre la imagen              Lecturas junto a la introducción
[Pregunta + acciones] [Imagen          [Pregunta + acciones] [Imagen]
                       Controles]      [Selector + medición]  [Imagen]
```

La segunda deja intacta la escala de la ilustración, separa los controles del área de contraste variable de la imagen y permite ubicar el selector por encima de la ilustración en móvil. Se conserva el encabezado editorial y se usan dos lecturas con cifras tabulares sobre `#eee9f6`. Los radios nativos, el anuncio de estado y la altura reservada para los datos se ajustaron con frontend-design y Modern Web Guidance. La URL lleva la selección pública y el ancla. La sesión en memoria conserva los resultados validados al pasar por portada, demo y editor.

### Colas de la clínica en comparación

Se probaron dos pistas alineadas y una gráfica superpuesta con respuestas reales de SimPy. Se eligió la superposición porque conserva las dos curvas en el mismo campo de visión a 1280 y 390 px. La base usa azul con trazo continuo y la alternativa ciruela con trazo discontinuo. La tabla y las etiquetas acompañan a los colores. El cursor común permite contrastar ambos conteos y llegar al primer instante de espera sin reproducir todo el horizonte.

El diagrama de la clínica coloca una marca por entidad en espera frente a Consulta y conserva la cantidad como texto. La reproducción comienza por acción del visitante. Las transiciones de radio, entrada de puntos y apertura de comparación respetan el movimiento reducido. El enlace a Comparar conserva su ancla, devuelve el foco al regresar y funciona con el fallback de navegación sin View Transitions.

### Inspector y edición de estaciones

Se probaron dos composiciones en la aplicación. A 1280 px, el diagrama ocupa 869 px con el inspector lateral visible y 1196 px al ocultarlo. El inspector empieza visible para configurar las estaciones. Al trabajar con cadenas largas se puede plegar y volver a abrir al seleccionar una estación. En móvil, la lista numerada permite seleccionar la estación y leer su nombre sin ampliar el diagrama. Los botones de deshacer y rehacer, y los enlaces a horizonte, réplicas y llegadas, se mantienen próximos a Ejecutar.

Para el arrastre se comparó un desplazamiento provisional de nodos y flechas con una marca de inserción sobre un trazado estable. Se usa la marca con el índice de destino. El orden cambia al soltar. La selección de la estación y su inspector siguen vinculados por ID, incluidos los enlaces desde errores de validación.

## Banco de pruebas en el editor

Se estudiaron dos composiciones a 1280 px. La prueba dentro del inspector entregaba acceso inmediato al ajuste, a costa de desplazar las propiedades de la estación. La prueba inferior permite leer el modelo base, la prueba y sus unidades con el ancho completo y conserva el inspector para editar. Se eligió la segunda. La paleta presenta primero las acciones del lienzo y agrupa por separado los resultados de búsqueda de estaciones. El orden visible distingue estaciones con el mismo nombre. El foco vuelve a la propiedad o al control elegido y `Alt+K` se ignora en campos editables.

## Actividad y fichas de proyecto

Se plantearon una vista centrada en la última decisión y una entrada centrada en el proceso. Se eligió conservar el proceso y la acción de continuar en la vista previa. La ejecución histórica y la ficha fijada se leen inmediatamente debajo, y cada una abre un destino específico. Una ficha distingue la conclusión escrita, los datos históricos y la fecha de registro. Al desaparecer una fuente, conserva la conclusión y muestra el estado de los datos.

## Portada y presentación

La composición con dos trazas en el hero permitía ver el resultado al primer vistazo y competía por espacio con el selector y la ilustración. Se eligió conectar la ilustración con Consulta mediante el indicador de recursos y continuar debajo con Recepción, Consulta y Alta. La lectura cambia al cambiar la capacidad o al recibir resultados. Se conservan la escala de la imagen y el espacio de los indicadores.

En el modo presentación, el fondo violeta de Intervalo sostiene tres momentos. La gráfica clara conserva la posición, la escala y el reloj mientras el contenido lateral pasa de espera a recursos y a resultados. El título toma el foco al cambiar de momento. Los enlaces permiten abrir cada momento directamente, y Escape devuelve a la comparación de la demo. Las transiciones de opacidad y posición son breves y se aplican solo con movimiento permitido. La gráfica, los datos y los controles permanecen disponibles en movimiento reducido.
