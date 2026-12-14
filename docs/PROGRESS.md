# Progreso de FlowLab

## 3 de diciembre de 2026 · Primer flujo vertical

Estado: editor y motor integrados en local. Se implementaron FL-01 a FL-04 y las verificaciones definidas para FL-09. El editor maneja procesos lineales, sus parámetros y resultados de SimPy obtenidos por la API. El trabajo queda registrado en la rama local `feature/fl-01-workspace-simulation` y se integra mediante una revisión y un merge local.

| Control | Resultado observado |
| --- | --- |
| Pytest y Ruff | 22 pruebas; análisis y formato correctos. Cobertura de líneas del backend 219/222 en el informe opcional. |
| Vitest, TypeScript, ESLint y Vite | 7 pruebas, tipos estrictos correctos, lint sin errores y build completo. |
| Playwright contra Docker | 7 pruebas en Chromium y 7 en WebKit. Ejecución, reordenamiento, recuperación, foco y resultados a tres tamaños. |
| Accesibilidad | axe sin hallazgos en las reglas ejecutadas a 1280, 390 y 320 px. Se verificó el flujo y el foco con teclado. El resultado se limita a la superficie probada. |
| Paquetes y secretos | npm audit y pip-audit sin vulnerabilidades conocidas al ejecutar; gitleaks sin hallazgos en el historial local. |
| SonarQube Community Build | Análisis local ejecutado. La observación sobre el PRNG corresponde al uso deliberado de semillas para simulación, y queda registrada sin ocultarla. El nuevo análisis confirmó únicamente `python:S2245`. SonarQube devolvió Quality Gate OK sin condiciones evaluadas en la línea base. |

El reloj decimal corrigió la clasificación de eventos exactamente en el horizonte. Un caso determinista anterior contaba once llegadas en vez de diez con intervalos de una décima de minuto. El cambio quedó cubierto por pruebas de regresión y contraste independiente.

El siguiente incremento incorporará PostgreSQL, migraciones, usuarios, proyectos e historial, con pruebas de acceso por propietario. La comparación de escenarios y la IA generativa del producto quedan en la [hoja de ruta](ROADMAP.md). El flujo de GitHub Actions está configurado localmente. La publicación del repositorio y la entrega en Teams requieren autorización. La aplicación está disponible solo en el entorno local.

## 3 de diciembre de 2026 · Cuentas, proyectos e historial

Estado: FlowLab 0.2.0 está operativo en Compose con PostgreSQL 17.12. Se implementó FL-05 y se mantuvo disponible el modo manual. El editor puede guardar y cambiar de escenario, consultar ejecuciones históricas y separar el trabajo por propietario. Cada ejecución queda vinculada a su versión exacta y seed.

| Control | Resultado observado |
| --- | --- |
| PostgreSQL, Alembic y Ruff | 25 pruebas de backend. La migración se aplicó en una base desechable y `alembic check` no encontró operaciones nuevas. |
| Vitest, ESLint y TypeScript | 7 pruebas de frontend, lint y build correctos. |
| Playwright contra Compose | 10 pruebas en Chromium y 10 en WebKit. Se probó el flujo con dos usuarios, el conflicto de versión, el foco de diálogos y la vista de 390 px. |
| Reinicio local | Una ejecución guardada volvió con HTTP 200, el mismo ID, la misma configuración y las mismas métricas tras el reinicio de los tres servicios. |
| Controles estáticos | actionlint correcto, auditorías de dependencias sin vulnerabilidades conocidas y Gitleaks sin hallazgos. SonarQube dejó visible el aviso de PRNG reproducible ya documentado. |

La validación de foco detectó que `autoFocus` de React podía dispararse mientras el diálogo seguía oculto. Se trasladó el foco inicial a la apertura del diálogo y se comprobó tanto el primer campo como Cancelar en una operación destructiva. Las capturas y resultados verificables están en el [índice de evidencia](evidence/README.md).

Siguiente incremento: comparación lado a lado de escenarios con replicaciones y medidas explícitas de incertidumbre. La integración de IA del producto y la preparación final de la sustentación están pendientes.

## 3 de diciembre de 2026 · Comparación de escenarios

FlowLab 0.3.0 permite comparar dos ejecuciones del mismo proyecto con sus versiones, semillas e indicadores. El intervalo t pareado se usa con el mismo conjunto de semillas. Con semillas disjuntas se usa Welch cuando se cumplen las condiciones documentadas. Las demás comparaciones se presentan de forma descriptiva.

| Control | Resultado observado |
| --- | --- |
| Backend con PostgreSQL y Ruff | 36 pruebas. Incluyen casos estadísticos con valores de referencia, semillas máximas, paginación y rechazo de recursos ajenos. |
| Frontend | 7 pruebas de Vitest, ESLint y compilación de TypeScript y Vite correctos. |
| Navegadores en Compose | 11 pruebas en Chromium y 11 en WebKit. La revisión visual ajustó el ancho de los encabezados a 390 px. axe no devolvió hallazgos en las reglas ejecutadas para el recorrido de comparación. |
| Dependencias y secretos | npm audit y pip-audit sin vulnerabilidades conocidas al ejecutar. Gitleaks sin hallazgos. |

Con ocho réplicas pareadas, aumentar de una a dos ventanillas elevó el rendimiento medio de 19,3125 a 29,5625 entidades por hora. El intervalo t aproximado al 95 % de la diferencia fue [7,1864; 13,3136] entidades por hora dentro del modelo ficticio. Las capturas y la respuesta de la API están en el [índice de evidencia](evidence/README.md).

Siguiente incremento: incorporar la generación de borradores y la interpretación de ejecuciones guardadas con un proveedor local. Una consulta inicial a Ollama confirmó que el equipo puede devolver JSON restringido por esquema con `qwen3:4b-instruct`.

## 3 de diciembre de 2026 · Asistencia local

FlowLab 0.4.0 completa FL-06 y FL-08 con un puente MCP privado. El editor revisa y confirma el borrador antes de aplicarlo. La explicación obtiene valores de PostgreSQL y del resultado calculado por SimPy. El proveedor puede sugerir un experimento pendiente y la interfaz lo presenta como tal.

| Control | Resultado observado |
| --- | --- |
| Backend | 53 pruebas en PostgreSQL desechable. Incluyen una sesión MCP real por stdio con un sustituto local de Ollama, orígenes, propiedad, tiempo máximo y entradas inválidas. |
| Frontend | 7 pruebas de Vitest, ESLint limpio y compilación TypeScript/Vite. |
| Chromium en Compose | 13 de 13 pruebas, incluido el recorrido con Ollama local y PostgreSQL. |
| WebKit en Compose | 12 de 12 pruebas del entorno sin IA, más el recorrido real de asistente en ejecución separada. |
| Oráculos de IA | Dos borradores completos, tres aclaraciones, y una explicación coincidieron con los criterios. Con el proveedor desactivado, se verificaron ambos errores 503, la simulación manual y el historial. |
| Auditoría de paquetes | pip-audit sin vulnerabilidades conocidas al ejecutar. |
| SonarQube Community Build | Análisis de 47 archivos, Quality Gate OK con una línea base sin condiciones evaluadas. El único aviso abierto fue `python:S2245` por el generador pseudoaleatorio reproducible del simulador. Las sesiones usan `secrets`. |

En el caso analítico de Consulta con llegadas fijas cada 2 minutos y servicio de 3 minutos, SimPy obtuvo 18 entidades por hora, 6 completadas, 4 pendientes y 2,5 minutos de espera media en 20 minutos de horizonte. La explicación citó esos valores y usó la cola media de 1,65 para proponer evaluar un recurso adicional. La ejecución de referencia y la propuesta permanecen separadas.

## 6 de diciembre de 2026 · Intervalo

La rama local de prueba integra el diseño elegido por el usuario. Incluye portada, una guía breve y la demo pública de dos capacidades. El espacio de trabajo incorpora la paleta de Intervalo y da una dirección propia a proyectos, modelo, historial, comparación y resultados. Un enlace de historial recupera la versión y el resultado persistidos tras recargar. El editor manual, la persistencia y la asistencia local se mantienen disponibles.

En el ejemplo determinista, SimPy calculó 13 min de espera y 14 entidades completadas con un recurso en Consulta. Con dos recursos calculó 0 min y 18 entidades completadas. Se verificaron las dos solicitudes HTTP, el reintento y el aislamiento de proyectos. La revisión de WebKit detectó una apertura del asistente durante la restauración de sesión y un aviso de ResizeObserver durante la medición inicial del editor. La comprobación posterior pasó tras esperar la sesión para abrir el asistente y acotar las mediciones del canvas.

Se guardaron capturas de escritorio y móvil en el material auxiliar. El siguiente incremento puede centrarse en recuperar borradores, hacer más legibles las diferencias entre escenarios y, después, representar la secuencia temporal de las colas con eventos emitidos por el simulador. [Recorrido de prueba](../README.md#recorrido-de-prueba) · [Capturas](evidence/README.md#incremento-5--intervalo)

| Control | Resultado observado |
| --- | --- |
| Pytest con PostgreSQL y Ruff | 53 pruebas aprobadas. Análisis estático sin hallazgos. |
| Frontend | 7 pruebas de Vitest. ESLint, TypeScript y compilación de Vite correctos. |
| Playwright en Compose | 15 pruebas aprobadas en Chromium y 15 en WebKit. Incluyen la demo pública, la navegación, el historial privado y el recorrido de Ollama local. |
| Accesibilidad | Sin hallazgos en las reglas de axe ejecutadas. Se comprobaron el foco, el teclado y el movimiento reducido. |

## 7 de diciembre de 2026 · Demo de sustentación de Intervalo

La demo guía las dos ejecuciones de la clínica desde la portada, deja consultar la cola de Consulta y cierra con una comparación descriptiva. El visitante puede abrir una copia editable de una de las capacidades probadas. En los proyectos se muestra qué cambió entre las configuraciones exactas asociadas a cada ejecución. Las ejecuciones siguen siendo inmutables y la reproducción queda acotada al caso público.

| Control | Resultado observado |
| --- | --- |
| Motor, API y PostgreSQL | 62 pruebas con PostgreSQL desechable. La traza del caso de un recurso coincide minuto a minuto con las llegadas y los inicios de servicio calculados. Con dos recursos la cola permanece en cero. Las métricas coinciden con el simulador sin traza. |
| Frontend | 10 pruebas de Vitest. ESLint, TypeScript y compilación de Vite correctos. La vista Comparar se carga al abrirla. |
| Playwright en Compose | 16 pruebas en Chromium y 16 en WebKit. Incluyen la demo, el cursor en el minuto 10, reproducción y pausa, cambios históricos con y sin intervalo disponible, copia al editor y el caso de Ollama local. |
| Revisión visual y accesibilidad | Capturas reales en escritorio y móvil. Se verificaron el teclado, el movimiento reducido y las reglas de axe ejecutadas. |

El caso determinista conserva 13 frente a 0 minutos de espera promedio y 14 frente a 18 atenciones completadas. Con un recurso, aparece una persona en cola en el minuto 10 y se contabilizan cinco al corte. Las tasas y el intervalo del proyecto estocástico se verifican por separado. La recuperación de borradores queda para un ciclo posterior. [Recorrido](../README.md#recorrido-de-prueba) · [Evidencia](evidence/README.md#incremento-6--demo-de-intervalo)

## 7 de diciembre de 2026 · Editor y proyectos

La biblioteca ofrece Continuar para volver al último escenario de cada proyecto. El editor distingue la configuración guardada de un borrador local y permite retomar incluso campos incompletos tras cerrar la pestaña. Si cambió la revisión base, la edición recuperada puede guardarse como alternativa. Se mantuvo disponible el editor si el navegador bloquea el almacenamiento.

Duplicar toma la configuración guardada y conserva el escenario activo. Guardar como alternativa usa la edición actual y abre el nuevo escenario al terminar. Se comprobó que ambos métodos conservan la configuración, la versión y el historial del escenario original. En la clínica, las dos configuraciones siguieron dando 14 y 18 atenciones completadas en las respectivas ejecuciones de SimPy.

La composición elegida conserva el diagrama como superficie principal y lleva la gestión de escenarios a una franja superior. La revisión y las capturas de escritorio y móvil están en el material auxiliar. El código del diagrama se carga al abrir el editor. [Guía](../README.md#retomar-y-preparar-una-alternativa) · [Evidencias](evidence/README.md#incremento-7--editor-y-proyectos)

| Control | Resultado observado |
| --- | --- |
| Motor y PostgreSQL | 62 pruebas de Pytest con PostgreSQL desechable. Ruff y formato correctos. |
| Frontend | 17 pruebas de Vitest. ESLint, TypeScript y Vite correctos. |
| Chromium | 22 pruebas de navegador contra Compose, incluida la integración con Ollama. En la instancia habitual pasaron las 10 pruebas del editor y la demo pública. |
| WebKit | Pasaron los 6 recorridos del editor y proyectos, más la regresión de Ollama. La prueba de teclado a 390 px pasó seis veces seguidas. La matriz completa se vio afectada por clics desplazados, reproducidos también en una página mínima de control. |
| Revisión visual | Antes y después del editor a 1440 y 390 px, biblioteca con recientes, conflicto y comparación a 1280 px. Se revisaron foco, movimiento reducido y las reglas de axe ejecutadas. |

## 7 de diciembre de 2026 · Diagnóstico de ejecuciones

Resultados ofrece selección de estación y réplica, utilización y cola media y máxima. Las ejecuciones guardadas permiten visualizar los cambios de cola con un cursor, reproducción y tabla. El cálculo parte de la versión y semilla históricas y exige coincidencia con los indicadores guardados. El CSV incluye todas las estaciones y réplicas. [Guía](../README.md#inspeccionar-una-ejecución-guardada) · [Lista de mejoras](ROADMAP.md#lista-de-mejoras-de-intervalo)

| Control | Resultado observado |
| --- | --- |
| Motor y PostgreSQL | 65 pruebas de Pytest con PostgreSQL desechable. Ruff y formato correctos. |
| Frontend | 18 pruebas de Vitest. ESLint, TypeScript y Vite correctos. |
| Chromium | 23 pruebas contra Compose, incluida la integración con Ollama. |
| WebKit | Pasó el nuevo recorrido de diagnóstico, teclado y descarga. |
| Revisión visual | Capturas a 1440 y 390 px. Sin desbordamiento a 390 px ni hallazgos de axe en las reglas ejecutadas. La clínica produjo 14 salidas y una entidad en espera en Consulta en el minuto 10. [Evidencia](evidence/README.md#incremento-8--diagnóstico-de-ejecuciones) |

## 8 de diciembre de 2026 · Portada y comparación pública

Los planes 001 y 002 se ejecutaron sobre la línea base `2989d92`. La portada ejecuta las dos capacidades mediante SimPy. La selección y las respuestas válidas sobreviven al paso a la demo y al regreso desde el editor. La cola de Consulta aparece en el diagrama y Comparar presenta las dos curvas con un reloj común. A los 10 min se leen 1 y 0 en cola. Las atenciones completadas pasan de 14 a 18 y la espera media de las completadas pasa de 13 a 0 min. El ensayo técnico automatizado quedó registrado en 8,03 s con ambas respuestas reales. [Planes](../plans/README.md) · [Evidencia](evidence/README.md#planes-000-a-002--portada-y-clínica)

| Control | Resultado observado |
| --- | --- |
| Frontend | ESLint, TypeScript, Vite y 24 pruebas unitarias. |
| Navegador | Nueve pruebas enfocadas en clínica, navegación y diagnóstico pasaron en cada motor. Los recorridos públicos conservan pruebas de puntero en Chromium y de teclado en WebKit por un desplazamiento del puntero reproducido en el entorno de pruebas. La matriz inicial completa de Chromium pasó 27 de 28. Ollama devolvió HTTP 503 en la regresión de proveedor real. El caso de simulación manual con proveedor indisponible pasó. |
| Rendimiento | La primera comparación de medianas frías subió de 100 a 244 ms en portada y de 68 a 176 ms en editor. En el ensayo intercalado con el mismo backend, las medianas fueron 60 a 56 ms y 60 a 64 ms. La diferencia inicial no se reprodujo en ese control. La portada cargó 3 113 bytes adicionales de JS y 1 194 de CSS y mantuvo la carga bajo demanda de editor y Comparar privado. |
| Traza densa | Reproducción de 4 638 puntos de SimPy. El minuto 60 y el cierre coincidieron con la API y no se observaron tareas largas durante la reproducción en esa prueba. |

## 8 de diciembre de 2026 · Editor con historial y validación enlazada

El plan 003 añade arrastre con destino visible, deshacer y rehacer, resumen de parámetros con acceso directo al campo y un inspector que se puede plegar. Elegir una estación o un error conserva la selección por ID. La validación indica los errores simultáneos y permite corregirlos sin perder el borrador. A 1280 px el lienzo pasa de 869 a 1196 px al plegar el inspector. A 390 px, la lista ordenada enlaza las estaciones con sus propiedades. [Evidencia](evidence/README.md#plan-003--inspector-y-edición)

Pasaron ESLint, TypeScript, Vite y las 27 pruebas unitarias. Los recorridos de editor y proyectos pasaron 16 de 16 en Chromium, incluidas las regresiones de PostgreSQL. WebKit pasó ambos recorridos nuevos de teclado y foco. El gesto de puntero se verificó en Chromium por el desplazamiento observado en el runner de WebKit. La auditoría de Chromium en los cuatro anchos no reportó hallazgos en las reglas de axe ejecutadas. En la regresión separada de IA, precargar `qwen3:4b-instruct` en Ollama permitió completar el borrador y la explicación reales. Pasaron ambas pruebas de asistencia.

## 8 de diciembre de 2026 · Biblioteca e historial de comparaciones

El plan 004 añade búsqueda, orden y una vista previa de un proyecto ya autorizado. El historial identifica horizonte y réplicas de la versión ejecutada. Desde dos filas del historial se elige Base y Alternativa. Desde un resultado se puede iniciar la pareja por cualquiera de los dos lados. La URL conserva la selección entre recargas y la API busca por IDs cuando quedan fuera de la primera página. La comprobación de propiedad se aplica antes de incorporar metadatos a la lista.

Pasaron 67 pruebas de Pytest con PostgreSQL desechable, Ruff, ESLint, 27 pruebas unitarias de frontend y el build. En navegador pasaron nueve pruebas de historial, proyectos y comparación en Chromium y las dos nuevas en WebKit. Se verificaron 21 proyectos, búsqueda por nombre con acentos, cuenta distinta con nombre igual, recuperación del historial y signo de la diferencia al invertir la pareja. [Evidencia](evidence/README.md#plan-004--biblioteca-e-historial)

## 8 de diciembre de 2026 · Inspección directa, colas privadas e impresión

El plan 005 lleva desde los indicadores de una estación hasta su inspector. El cursor puede saltar al inicio de la espera o a su primer máximo registrado. La comparación privada cruza los IDs de las estaciones de las versiones ejecutadas y conserva las semillas de las réplicas elegidas. En el caso de prueba, la serie corta termina a los 60 min. A los 120 min se leen 5 entidades en la base y «Sin dato» en la alternativa. Se comprobó la descarga CSV y que un fallo de reconstrucción permite reintentar y mantiene el informe de métricas.

Pasaron las pruebas dirigidas en Chromium y WebKit, además de lint, 27 unitarias y build. La impresión A4 tiene tres páginas con texto seleccionable y la gráfica completa en la segunda. Se verificaron nombres largos, saltos de página, unidades, semillas y el texto que explica la comparación descriptiva. [Evidencia](evidence/README.md#plan-005--colas-privadas-e-impresión) · [Método de impresión](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Media_queries/Printing)

## 10 de diciembre de 2026 · Asistente y casos de la guía

El plan 006 permite editar la propuesta de IA y revisar cada diferencia antes de aplicarla. Las observaciones de una explicación llevan a su métrica o estación dentro de la misma ejecución. La guía abre copias de clínica y logística. En logística, SimPy produjo seis completadas, cuatro pendientes, una espera media de 2.5 min y la primera cola en Empaque al minuto 4. La copia arrojó el mismo resultado completo.

Pasaron 11 pruebas dirigidas en cada navegador. Se usó Ollama real para propuesta y explicación, y respuestas controladas para aclaración y fallo del proveedor. Se inspeccionaron las capturas de la guía, la revisión y la explicación. Pasaron Ruff y el conjunto de Pytest con PostgreSQL desechable, además de lint, Vitest y build. [Evidencia](evidence/README.md#plan-006--asistente-y-casos-de-la-guía)

## 10 de diciembre de 2026 · Sensibilidad y objetivos operativos

El plan 007 permite comparar entre dos y cinco capacidades de una estación sin alterar el escenario guardado. El barrido de Consulta mostró el mismo resultado observado con dos y tres recursos en la clínica. Desde Comparar se pueden evaluar objetivos con las réplicas de cada ejecución histórica antes de leer el informe. Los casos con espera indefinida conservan su propio recuento y las diferencias de horizonte se muestran por ejecución.

Un ensayo de 100 000 visitas planificadas tardó 0.762 s por ASGI. Se verificó el límite de carga, la propiedad, el tiempo máximo, el comportamiento del turno al desconectarse y las semillas de un caso estocástico. Los recorridos de barrido y comparación pasaron en Chromium y WebKit. [Evidencia](evidence/README.md#plan-007--experimentos-operativos)

## 10 de diciembre de 2026 · Intercambio de modelos

El plan 008 añade descarga de la configuración y una vista previa editable en el navegador. Se puede iniciar la revisión antes de entrar a una cuenta. Para guardar, se comprueban la sesión y el proyecto y se crea un escenario nuevo. Se probó que un archivo inválido conserva la revisión anterior, que abrir la copia enfoca el editor y que un cambio de cuenta durante la vista previa impide guardar bajo una identidad distinta.

La clínica determinista y una configuración estocástica de seis réplicas reprodujeron todos sus indicadores y semillas con la misma versión de SimPy. Pasaron ocho pruebas dirigidas de editor, proyectos e intercambio en Chromium, y las dos de intercambio en WebKit. [Evidencia](evidence/README.md#plan-008--intercambio-de-modelos)

## 10 de diciembre de 2026 · Verificación de la primera ronda

Se revisaron 34 estados de la portada, clínica, editor, biblioteca, resultados y comparación a 1440, 1280, 390 y 320 px. Se guardaron 26 capturas, sin desbordamiento de página ni hallazgos en las reglas de axe ejecutadas. La traza densa de 4 638 puntos mantuvo 410 entidades en cola al minuto 60 y 818 al terminar, de acuerdo con la respuesta de SimPy. El observador de Chromium no registró tareas largas durante esa reproducción.

En tres cargas frías, las medianas observadas de LCP fueron 100 y 84 ms en portada, y 68 y 60 ms en editor, entre `2989d92` y `05cf401`. El CLS fue 0.001 y 0 en portada, y 0.006 en ambas mediciones de editor. Crecieron 13 150 bytes de JavaScript transferido en portada y 14 604 en editor. Los tiempos son mediciones locales. Se verificaron las 39 pruebas de Chromium en dos ejecuciones por el límite de autenticación y los casos nuevos en WebKit. [Evidencia](evidence/README.md#cierre-de-la-primera-ronda--plan-000)

## 10 de diciembre de 2026 · Prueba temporal y búsqueda en el editor

El editor permite buscar estaciones por nombre y posición, encuadrar el proceso y abrir una prueba de capacidad. El experimento conserva la edición actual, usa las dos configuraciones de la misma prueba y advierte cuando el modelo cambió después. Guardar una alternativa requiere un nombre y confirmación. Al cerrar la comparación, el foco regresa al control que permite ejecutarla. [Evidencia](evidence/README.md#plan-009--pruebas-temporales-y-búsqueda)

## 10 de diciembre de 2026 · Actividad y fichas de decisión

La vista previa del proyecto abre el proceso, su última ejecución y la ficha fijada. El modelo actual se identifica como posterior cuando difiere de la revisión ejecutada. Cada ficha registra el par y una conclusión opcional. Su enlace recupera las ejecuciones históricas, y la impresión A4 incluye conclusión, resultados y procedencia. Si se elimina una ejecución se conserva el texto de la ficha y se informa que falta esa fuente. El acceso y la fijación se comprobaron con otra cuenta. [Evidencia](evidence/README.md#plan-010--ficha-de-decisión)

## 10 de diciembre de 2026 · Portada y modo presentación

La portada enlaza la ilustración con la estación de Consulta y la presentación recorre cola, cambio y resultado con un cursor compartido. A 1280 × 720, la vista contiene las dos trazas, el reloj y la lectura de ambas series. El ensayo automatizado conserva las observaciones originales de SimPy. Se verificaron los enlaces directos, la vuelta al editor y el movimiento reducido en Chromium y WebKit.

La matriz final conserva 34 estados sin desbordamiento de página ni hallazgos en las reglas de axe ejecutadas. Las medianas locales de tres cargas frías pasaron de 84 a 60 ms en portada y se mantuvieron en 60 ms en editor entre `05cf401` y `7b30f12`. El CLS se mantuvo en 0 y 0.006, respectivamente. La portada transfirió 2 290 bytes adicionales de JavaScript y 921 bytes de CSS. La traza de reproducción del caso público no registró tareas de 50 ms o más en Chromium. [Evidencia](evidence/README.md#plan-011--portada-y-modo-presentación)

La regresión cubrió 44 casos de Chromium en lotes separados por el límite de autenticación. Corrigió un salto de foco intermitente al usar el enlace de salto en móvil y repitió el caso 12 veces con éxito. La repetición de los 13 casos del editor, proyectos y demo pasó en ambos navegadores. También pasaron 76 pruebas de backend con PostgreSQL, 78 unitarias de frontend y la compilación. Los dos casos de presentación pasaron en la instancia local del puerto 4173 tras aplicar la migración de fichas.

## 12 de diciembre de 2026 · Clínica en vivo

FL-10 permite detener la comparación en el primer máximo, registrar una predicción opcional y contrastarla con las altas calculadas. Cambios en ClinicPresentation, QueueComparison, clinic-presentation.css y presentation.spec.ts. Se conserva el contrato de la API y el gráfico mantiene un cursor común. La demo abre en `/demo?presentar=cola`.

Pasaron Ruff, 32 pruebas de API y simulación, ESLint, 78 pruebas de Vitest y la compilación de Docker. La instancia local pasó cuatro casos de presentación y reproducción por navegador y seis repeticiones adicionales por navegador del caso de predicción en Chromium y WebKit. Falta cronometrar la exposición oral y actualizar el paquete de entrega antes de subirlo.

## 13 de diciembre de 2026 · FL-16 · En movimiento

La portada, la guía, los proyectos, el editor y los resultados comparten la identidad descrita en DESIGN.md. MotionHero conserva la cinta animada, IndustryScene ilustra etapas y ProcessLab permite comparar uno, dos y tres puestos y continuar en el editor. La API y el cálculo de SimPy siguen intactos. Las propuestas anteriores y el PowerPoint editable con cinco diapositivas y notas permanecen en el material auxiliar. El guion actualizado está en `sustentacion/movimiento/Ensayo.md`.

Pasaron ESLint, 83 pruebas de Vitest, compilación, Ruff y 76 pruebas de pytest con PostgreSQL 17 temporal. En Docker pasaron los 21 casos públicos tanto en Chromium como en WebKit. La revisión visual y la medición local están en [Evidencias](evidence/README.md). Falta ensayar en el equipo de proyección y actualizar el paquete de entrega cuando se cierre la versión académica.

## 13 de diciembre de 2026 · Preparación de la entrega

El [índice académico](ACADEMIC_DELIVERY.md) vincula las doce evidencias. BACKLOG.md identifica el origen retrospectivo de FL-01 a FL-16. DATA_MODEL.md incluye las fichas de decisión, README.md muestra el ensayo de manufactura y CHANGELOG.md recoge el corte académico. La verificación de la rama se puede consultar en el PR vinculado al [issue de entrega](https://github.com/notSoEliel/FlowLab/issues/1). Antes de presentar el enlace privado en Teams se debe comprobar que la cuenta del evaluador tenga acceso.

## FL-17 · 13 de diciembre de 2026

Showcase añade portada, propuesta guardada y editor acotado antes de la demo de tres momentos. En la primera revisión pasaron seis pruebas focalizadas de Chromium. Se midieron 1280 × 720 y 1440 × 900 sin desplazamiento horizontal ni vertical y se revisó el flujo en móvil. El [README](../README.md) indica el enlace y los controles. La etiqueta v1.0.0 conserva el estado evaluado en el PDF.

## 14 de diciembre de 2026 · FL-18 a FL-20

Laboratorio con objetivos por réplica, cinco configuraciones, inspector por etapa y cronología para turnos fijos. Ver [resultados y método](evidence/LAB_SIMPY.md), [pruebas](TRACEABILITY_MATRIX.md) y [revisión independiente](AI_DEVELOPMENT_LOG.md). El recorrido clínico conserva sus parámetros. La etiqueta v1.0.0 permite recuperar la versión académica previa. Como seguimiento, validar la capacidad elegida con nuevas semillas antes de generalizar conclusiones de Servicios.
