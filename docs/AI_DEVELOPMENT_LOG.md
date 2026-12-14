# AI Development Log

Eliel García · 1GS242 · 3 al 13 de diciembre de 2026

Pregunta académica: ¿cómo utilizar IA para acelerar el ciclo de desarrollo conservando la calidad del software?

Eliel definió el problema, el outcome, el alcance del proyecto individual y el planteamiento original de arquitectura. El historial de desarrollo contiene commits registrados como Eliel G y como Codex — FlowLab. La identidad Git por sí sola no permite atribuir cada línea a una persona o a un agente. Este registro documenta las intervenciones observadas y las decisiones de Eliel.

| Etapa | Participación real | Decisión o evidencia |
| --- | --- | --- |
| Requisitos | Agente principal, a partir del enunciado y la propuesta de Eliel | Transformó el alcance aprobado en criterios verificables FL-01 a FL-09. El corte de la primera sesión se fijó en un flujo manual de extremo a extremo. |
| Diseño | Agente de frontend | Contrastó dos composiciones de herramienta profesional. Aplicó Anthropic frontend-design y Chrome Modern Web Guidance. Ver [DESIGN.md](../DESIGN.md). |
| Arquitectura | Agente principal y agente de simulación | Mantuvieron el backend modular y el contrato lineal, y fijaron límites, métricas y reproducibilidad. |
| Implementación | Agentes de simulación y frontend | Implementaron motor y editor en directorios separados. El agente principal construyó la integración entre ambos. |
| Pruebas y revisión | Revisor independiente y agente principal | El revisor detectó que la suma binaria de diez intervalos de 0,1 min admitía eventos en el corte. Se aplicó reloj decimal y se agregaron regresiones. El revisor contrastó 160 combinaciones contra un cálculo independiente de disponibilidad de servidores sin encontrar discrepancias tras la corrección. |
| Seguridad | Agente de simulación, revisor independiente y agente principal | Se añadieron validación estricta, presupuesto de simulación, límite de 64 KiB, mensajes públicos de error y auditoría de dependencias. |
| Integración | Agente principal | Configuró un flujo local navegador → API → SimPy → indicadores. Se comprobó cambiar la capacidad de Consulta y simular de nuevo con los mismos parámetros. |
| Diseño de skills | Agente de skills | Creó `flowlab-simulation-review` y validó su estructura con Skill Creator nativo. Cuatro sesiones resolvieron pares de casos con y sin la skill. El evaluador cualitativo desconocía las condiciones. [Evidencia del ensayo](evaluations/skill-simulation/PROTOCOL.md). |
| Documentación | Agente principal | Conservó el outcome y el diagrama originales, documentó el contrato nuevo y registró los resultados y pendientes. |

La segunda simulación de la demo cambió un solo parámetro: de uno a dos recursos en Consulta. En el ejemplo sintético y determinista, las entidades completadas pasaron de 14 a 18, las pendientes de 6 a 2 y la espera promedio de 13 a 0 min. Es una observación del modelo configurado para 120 minutos, sin inferencia sobre una clínica real.

La evaluación de la skill empató en la puntuación numérica. Con la guía, los revisores hicieron más explícita la conciliación de entidades y la naturaleza manual de los resultados. El experimento no mide tiempo de desarrollo humano ni demuestra una mejora general de productividad.

## Incremento 2 · Proyectos e historial

El subagente de persistencia preparó el esquema, la migración, las sesiones y los endpoints privados. El subagente de interfaz preparó los componentes y el cliente de proyectos. Un tercer subagente escribió los recorridos de navegador y las comprobaciones HTTP por propietario. Los tres alcanzaron el límite de uso de la sesión. Codex completó la conexión con el editor, los estilos, la configuración de Compose y CI y la verificación directa.

La revisión hizo explícito el contrato de versión esperada para impedir que un borrador antiguo sobrescriba un escenario compartido entre pestañas. La prueba en PostgreSQL repite dos cambios concurrentes sobre la misma revisión y solo deja que se confirme uno. La prueba en navegador contrasta el resultado guardado con su versión anterior después de volver a iniciar sesión.

La revisión visual conservó el lienzo del motor y agregó una biblioteca de escenarios que se puede gestionar con teclado. Playwright comprobó el foco inicial del formulario y la acción segura en confirmaciones destructivas. Se guardaron capturas de las ejecuciones reales con cuentas desechables y datos ficticios.

## Incremento 3 · Comparación de escenarios

El agente principal implementó el análisis de resultados persistidos y el contrato de comparación. Un subagente metodológico revisó los intervalos pareado y de Welch, comprobó un caso con valores de referencia y revisó la consulta privada. Su revisión señaló que un resultado histórico con un conjunto de semillas incompleto podía presentarse como válido. Se añadió una comprobación de integridad con pruebas de regresión.

Un subagente de frontend implementó los selectores, la tabla de indicadores y la visualización en la biblioteca de proyectos. Aplicó Anthropic frontend-design y Chrome Modern Web Guidance. El agente principal integró el recorrido de navegador con ejecuciones reales de SimPy y verificó los valores presentados contra la API.

La prueba de capacidad se sirve de una estación ficticia con llegadas exponenciales y dos configuraciones de capacidad. Ambas ejecuciones comparten ocho semillas. El resultado se interpreta dentro del modelo simulado. El uso de un modelo generativo local se limitó a una prueba de disponibilidad de salida estructurada para el siguiente incremento.

## Incremento 4 · IA local mediante MCP

El agente principal implementó los prompts, la validación y el servidor MCP privado. El subagente de interfaz creó el flujo de revisión del borrador y el bloque de explicación. Un revisor independiente comprobó límites de red, liberación de conexiones de PostgreSQL, propiedad de la ejecución y cita de las métricas. Otro subagente preparó el oráculo y el runner. El agente principal completó las ejecuciones reales tras alcanzarse el límite de uso de los agentes de revisión.

En la primera prueba real, Qwen generó una configuración estructuralmente válida que omitía el intervalo de llegadas. Se añadieron ejemplos para distribuciones y un invariante que impide un límite positivo sin intervalo en borradores generados. La primera explicación devolvió una referencia fuera del catálogo. El esquema pasó a enumerar los IDs posibles de cada ejecución. Las dos salidas se volvieron a comprobar con los oráculos y el recorrido completo de navegador tras conectar MCP.

Se registró el uso de IA de desarrollo en los commits y las revisiones. La IA del producto genera borradores y elige referencias de una ejecución existente. SimPy calcula las métricas. Las duraciones observadas en el runner corresponden a llamadas HTTP locales e incluyen el puente MCP.

## Incremento 5 · Intervalo

El usuario eligió la variante Intervalo tras revisar tres prototipos. El subagente de frontend implementó la portada, el método y la demo, y verificó sus interacciones en Chrome. El agente principal integró la navegación, el editor y las vistas privadas, y ejecutó la verificación de regresión. Se consultaron Anthropic frontend-design y las guías Motion y Same-document transitions de Google Chrome Modern Web Guidance.

La revisión detectó un pie sin estilo y ajustó el encabezado móvil. La prueba de recuperación interrumpió una petición de la demo y completó el reintento contra la API real con la misma capacidad. El arte de la portada es una ilustración generada para la variante. Las capturas de validación se tomaron del sitio en ejecución.

## Incremento 6 · Recorrido de sustentación de Intervalo

El usuario eligió la comparación como cierre, acotó la reproducción al caso público y dejó para después la recuperación de borradores. El subagente de requisitos verificó que las configuraciones históricas ya estaban en PostgreSQL y que el motor conservaba agregados de cola. Implementó el endpoint de la clínica y sus pruebas de referencia. Dos subagentes de frontend prepararon la gráfica, el cliente de la demo y la vista de diferencias. Los subagentes alcanzaron el límite de la sesión. El agente principal completó la integración, el diseño de las pantallas, las comprobaciones de navegador y la documentación.

Se consultaron frontend-design de Anthropic y Modern Web Guidance de Google. La revisión de la captura de comparación detectó dos rótulos contiguos en la lectura de rendimiento. Se ajustó la jerarquía del indicador y se volvió a ejecutar la vista. La gráfica pública y sus tablas representan datos de SimPy. El asistente generativo se verificó como regresión separada.

## Incremento 7 · Espacio de trabajo y proyectos

El usuario priorizó editor y proyectos. Acordó recuperar los borradores en el mismo navegador y conservar acciones separadas para duplicar el escenario guardado y guardar la edición como alternativa. Un subagente leyó el flujo existente e implementó el almacenamiento local y sus pruebas. Un subagente de frontend exploró dos composiciones y preparó la biblioteca, la lista de escenarios y los estilos. Un subagente de revisión escribió los recorridos de navegador. El agente principal integró el estado del editor, las rutas, las operaciones de escenarios y la verificación local.

El borrador se asocia a cuenta, proyecto y escenario. Conserva los valores editables y la revisión de origen. La integración detecta un borrador local distinto antes de reemplazarlo, mantiene el control de versión de PostgreSQL y ofrece guardar una alternativa si la versión de origen ya cambió. La creación de escenarios usa el contrato existente. Se consultaron frontend-design de Anthropic y las guías de adaptación, privacidad y seguridad de Modern Web Guidance.

La revisión en navegador detectó que el salto móvil desplazaba la página y el manejador del historial volvía a enfocar el contenido principal. Se hizo explícito el foco del editor y se limitó la restauración de foco al cambio de ruta. Las pruebas ejercitan el salto móvil y la edición con teclado.

## Incremento 8 · Diagnóstico de ejecuciones

Un subagente implementó y probó la reconstrucción privada desde la versión histórica. Otro generalizó la reproducción de la clínica para representar las colas de cualquier estación. El agente principal integró la selección, la descarga CSV y la comprobación con el caso de la clínica. Se consultaron frontend-design de Anthropic y las guías de tablas responsivas y adaptación de Modern Web Guidance de Google.

## Planes 000, 001 y 002 · Portada y clínica

Un subagente obtuvo la línea base a partir de `2989d92` en un Compose desechable. Otro preparó pruebas de reutilización de respuesta, reintento, respuesta tardía y navegación al editor. Un tercero contrastó dos composiciones para las colas, generalizó el reloj y añadió casos de simulaciones fraccionarias y horizontes distintos. El agente principal integró la portada, el estado entre rutas, la representación de la cola en el diagrama y el recorrido de la comparación. La revisión con axe detectó contraste bajo en el botón de copia dentro de la sección violeta. Se ajustó el color, se inspeccionaron las capturas y pasaron las pruebas dirigidas en Chromium y WebKit. La interfaz conserva las lecturas de SimPy y el ensayo técnico archiva los dos cuerpos de respuesta.

## Plan 003 · Editor y validación

Un subagente implementó el arrastre, probó 1, 3 y 12 estaciones y ajustó el contraste del agarre después de revisar una captura. Otro unificó el análisis de campos inválidos con la validación que ya usa el editor para preparar solicitudes a SimPy. El agente principal integró los errores con foco por estación, el historial local del borrador, los atajos, el inspector plegable y la lista móvil. La comprobación en navegador cubrió arrastre de Chromium, reordenamiento por teclado y las regresiones de borradores en PostgreSQL. Los comandos y las capturas están en Progreso y Evidencia.

## Plan 004 · Biblioteca y selección de ejecuciones

Tres subagentes trabajaron sobre biblioteca, recuperación de metadatos en el backend y restauración de selección en Comparar. El agente principal conectó historial, resultados, URL y pruebas de aceptación. Se probó el límite de la página ordinaria con más de cien ejecuciones en PostgreSQL. En navegador se verificó la consulta por ID cuando una ejecución queda fuera de las opciones inicialmente visibles. El ajuste al selector de prueba distingue «Abrir modelo» de «Continuar» después de previsualizar un proyecto. Las pruebas del entorno desechable mantuvieron activo el límite de registro y se repitieron en secuencia después de alcanzarlo al correr varios lotes concurrentes.

## Plan 005 · Diagnóstico privado e impresión

Dos subagentes implementaron los enlaces del inspector y la reconstrucción paralela del par de colas. El agente principal integró ambos flujos y verificó la impresión. El primer PDF tenía cuatro páginas y dejaba dos filas aisladas en la última. Se compactaron tablas y gráficos, y se repitió la impresión hasta verificar tres páginas legibles con Poppler y pypdf. Las verificaciones del motor, de selección histórica y de descarga están en las pruebas dirigidas.

## 12 de diciembre de 2026 · Predicción del público en FL-10

Eliel pidió una nueva experiencia para la sustentación. El agente de interfaz implementó la sala de espera, la selección opcional de altas y el salto al máximo. El agente de propuestas preparó cinco prototipos de portada fuera del repositorio. Ambos consultaron frontend-design y Modern Web Guidance. El agente principal verificó los resultados mediante la API, preparó la presentación y reprodujo en Docker un fallo de foco con teclado. El foco diferido del título podía interrumpir una selección inmediata. Se protegió la interacción ya iniciada y se retiró el fundido de texto que producía contraste bajo durante la entrada.

Playwright eligió 20 altas como dato de prueba. SimPy devolvió 18 con dos recursos. La elección solo vive en la vista y no modifica el cálculo. El ensayo no representa una votación humana. Se verificó con Chromium y WebKit en el puerto 4173. Las capturas y el ensayo JSON quedan en el material auxiliar, en `capturas/reforma12/`.

## 13 de diciembre de 2026 · FL-16 · Identidad y experimentos

Eliel eligió En movimiento, Planta abierta y Pulso. Con frontend-design y Modern Web Guidance, los agentes brand, iso y lab trabajaron en la identidad, los SVG y el laboratorio. El agente principal integró las piezas, verificó el traspaso de parámetros y preparó la presentación con Presentations. La revisión independiente de revision_final llevó a distinguir la demo fija del modelo editable, explicar el efecto de agregar un puesto y reorganizar la navegación en dos columnas en pantallas estrechas.

En el primer pase de Docker, Chromium aprobó 20 de 21 casos. La traza mostró que durante la transición se podía pulsar el control de la portada en vez del de la demo porque compartían nombre. Se diferenció la acción de la portada y se comprobó la llegada a la demo antes de simular. Pasaron seis repeticiones y las cinco suites públicas en ambos navegadores. La elección de 20 en la prueba de audiencia fue automática. El motor calculó 18 altas con dos puestos.

En la regresión con PostgreSQL temporal, la vista previa devolvió 403 en registros válidos. Se declaró el origen exacto de la interfaz en la API de Playwright. Cuatro casos posteriores recibieron 429 al superar entre todos el límite de autenticación de una dirección. Se separó la suite en tres grupos con procesos independientes, sin cambiar los controles del producto. La prueba de Ollama se ejecutó aparte contra una instancia local con nube desactivada. La generación, revisión y explicación pasaron. Pydantic emitió una advertencia por el campo json de GeneratedJSON al usar MCP. No se suprimió.

## 13 de diciembre de 2026 · Revisión de entrega

Eliel eligió GitHub privado y autorizó publicar el seguimiento y preparar un PR. Codex contrastó la guía con los documentos y las migraciones. Detectó que faltaba decision_cards en el diagrama, incorporó sus dos referencias anulables y el límite de una ficha fijada por proyecto. Conservó la atribución de los commits históricos. Los nombres de autor de Git identifican cuentas y deben interpretarse junto con las contribuciones descritas en este registro.

El [issue de entrega](https://github.com/notSoEliel/FlowLab/issues/1) documenta el trabajo actual. Los [16 issues de requisitos](BACKLOG.md) se registraron después del desarrollo y remiten a cambios anteriores. La [ejecución del código base en GitHub Actions](https://github.com/notSoEliel/FlowLab/actions/runs/49086692171) aprobó 76 casos de Pytest, 83 de Vitest y 46 de Playwright. Se omitió en CI la integración con Ollama real, probada por separado en local. No se atribuye la revisión automática a un revisor humano.

El agente de revisión independiente comprobó los enlaces, los doce elementos del índice y las relaciones de la migración 0002 en el [PR 18](https://github.com/notSoEliel/FlowLab/pull/18). Se corrigió la descripción de las dos identidades Git y se enlazó el PR de forma directa. La instalación local en una clonación limpia del código base, con PostgreSQL temporal, reprodujo los 76 casos de Pytest, 83 de Vitest y 46 de navegador. La prueba opcional de Ollama quedó fuera de esta corrida.

## 13 de diciembre de 2026 · Ensayo ampliado

Eliel pidió enseñar el papel de la IA del producto en una demo de menos de cuatro minutos con cinco diapositivas. El agente de evidencia generó un borrador local mediante create_draft, MCP y Qwen3. El primer intento alteró la escritura de los nombres. Al pedir que se respetaran tildes e identificadores, la segunda propuesta coincidió con la configuración de la clínica. La respuesta guardada evita depender de la inferencia en el escenario. Los cálculos de la demo se ejecutan en SimPy al confirmar el cambio de capacidad.

El agente de presentación sincronizó las notas con el guion. El agente principal reutilizó la portada y el diagrama de React Flow, restringió la edición a Consulta y comprobó los controles en Chromium. Las tres pruebas nuevas incluyen una incompatibilidad provocada en el navegador de prueba y recuperación tras restaurar el servicio. El tiempo de exposición es un objetivo de ensayo.

## 14 de diciembre de 2026 · Laboratorio experimental

Eliel pidió cinco demostraciones distintas, con prioridad para la estabilidad de la clínica. Codex abrió los issues 19–21, comprobó las ocho pruebas iniciales del recorrido y registró los 15 casos originales. En los cinco, dos y tres puestos daban 18 salidas. El agente matematica contrastó 57 combinaciones con SimPy. El agente traza incorporó el observador de cierre y sus pruebas. El agente graficas implementó la reproducción. El agente principal integró controles, interpretación sin LLM, objetivos y pruebas, con frontend-design, Modern Web Guidance y flowlab-simulation-review.

El agente revision_lab inspeccionó doce capturas de escritorio y móvil. Sugirió identificar la etapa cuya capacidad varía en la leyenda, igualar las escalas, advertir del límite de pacientes e indicar cuándo falta la espera. Se aplicaron esas correcciones y se alineó la lectura de Manufactura con los máximos visibles. Una prueba asumía que el pico de 12 coincidía con el cierre. Al comprobar la traza se corrigió la expectativa a 11 y se conservaron ambas comprobaciones. Se ajustó también la selección por nombre accesible del objetivo.

Pasaron 13 pruebas dirigidas en Chromium y las mismas 13 en WebKit, 83 de Vitest, ESLint, TypeScript y la compilación. Las cinco vistas iniciales a 1440, 1280, 390 y 320 píxeles no presentaron desbordamiento horizontal ni hallazgos de axe en la sección probada. El análisis visual y las pruebas automáticas cubren estados concretos. Las ilustraciones son conceptuales. Los conteos y la reproducción proceden de la ejecución matemática.
