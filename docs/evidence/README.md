# Evidencia del primer incremento

Las capturas originales y respuestas JSON del motor se guardaron en la carpeta auxiliar junto al repositorio. Los tests end-to-end se pueden repetir con `FLOWLAB_E2E_BASE_URL=http://127.0.0.1:4173 FLOWLAB_EVIDENCE_DIR=/ruta/de/capturas npm run test:e2e`, con la aplicación disponible.

| Evidencia | Archivo en la carpeta auxiliar |
| --- | --- |
| Proceso de ejemplo en escritorio, capacidad inicial | `capturas/01-capacidad-base-1440.png` |
| El mismo modelo con una unidad extra en Consulta | `capturas/02-capacidad-alternativa-1440.png` |
| Controles y resultados legibles a 1280, 390 y 320 px | `capturas/03-resultados-1280.png`, `03-resultados-390.png` y `03-resultados-320.png` |
| Solicitudes y respuestas reales de la demo en Docker | `verificaciones/demo-resultados.json` |
| Análisis estático de SonarQube | `verificaciones/sonarqube.json` |

La evidencia del trabajo de los agentes y la corrección del error de precisión se documentan en el [AI Development Log](../AI_DEVELOPMENT_LOG.md). Para verificar la comparación de skills, usa las [respuestas originales y el evaluador](../evaluations/skill-simulation/PROTOCOL.md).

## Incremento 2

Los resultados en Docker se comprobaron con una instancia PostgreSQL desechable. En la carpeta auxiliar, `capturas/persistencia/04-proyecto-y-ejecuciones-1440.png` muestra las versiones ejecutadas y `capturas/persistencia/05-proyecto-390.png` el espacio de trabajo en móvil. `verificaciones/persistencia-reinicio.json` conserva la respuesta de una ejecución recuperada después de reiniciar los servicios. `verificaciones/persistencia-sonarqube.json` y `verificaciones/persistencia-coverage.xml` contienen el análisis estático y la cobertura observada.

## Incremento 3

`capturas/comparacion/comparacion-1280.png` y `comparacion-390.png` muestran la misma comparación en el navegador. `capturas/comparacion/comparacion-pareada.json` conserva la respuesta real de FastAPI. Para repetir la captura, apunta `FLOWLAB_E2E_BASE_URL` a una instancia local con PostgreSQL, activa `FLOWLAB_REQUIRE_PERSISTENCE=1` y define `FLOWLAB_COMPARISON_EVIDENCE_DIR` antes de ejecutar `npm run test:e2e -- tests/e2e/comparison.spec.ts`.

## Incremento 4

`capturas/asistente/` conserva la descripción ingresada, el borrador revisable, la explicación en escritorio y móvil, y `interaccion-real.json` con la conversación y los resultados verificados. Las imágenes corresponden al recorrido Chromium con el puente MCP real. `verificaciones/asistente-mcp-real.json` guarda el informe de evaluación de Ollama. `verificaciones/asistente-mcp-desactivado.json` conserva las verificaciones del modo manual sin proveedor. Repite los casos con el [runner y su oráculo](../evaluations/assistant/README.md).

## Incremento 5 · Intervalo

`capturas/intervalo/` en el material auxiliar contiene la portada y la demo a 1440 y 390 px, y el editor integrado a 1440 px. La captura `02-demo-comparada-1440.png` muestra las respuestas de dos simulaciones reales. El recorrido se puede repetir con `npm run test:e2e -- tests/e2e/intervalo.spec.ts`. Para guardar nuevas capturas se indica el directorio con `FLOWLAB_INTERVALO_EVIDENCE_DIR`.

## Incremento 6 · Demo de Intervalo

`capturas/intervalo-demo/` en el material auxiliar reúne la portada, la cola de Consulta con una persona en espera en el minuto 10, la comparación tras ejecutar las dos capacidades y la copia abierta en el editor. En `privada/` están las capturas de la comparación a 1280 y 390 px y la respuesta real del motor de comparación con configuraciones históricas.

Para regenerar las capturas de la demo, define `FLOWLAB_INTERVALO_EVIDENCE_DIR` y ejecuta `npm run test:e2e -- tests/e2e/intervalo.spec.ts`. Para las privadas, usa `FLOWLAB_COMPARISON_EVIDENCE_DIR` y las condiciones de PostgreSQL del incremento 3. Las pruebas trabajan con configuraciones ficticias.

## Incremento 7 · Editor y proyectos

`capturas/editor-proyectos/antes/` en el material auxiliar conserva el editor y la biblioteca del commit anterior con la clínica ficticia. `despues/` reúne el editor renovado, la recuperación de un borrador a 1440 px, una edición incompleta a 390 px, el conflicto de revisión a 1280 px y la comparación de las simulaciones conservadas.

Para regenerar las capturas del recorrido, apunta `FLOWLAB_E2E_BASE_URL` a una instancia con PostgreSQL desechable, activa `FLOWLAB_REQUIRE_PERSISTENCE=1`, define `FLOWLAB_WORKSHOP_EVIDENCE_DIR` y ejecuta `npm run test:e2e -- tests/e2e/editor-projects.spec.ts`.

## Incremento 8 · Diagnóstico de ejecuciones

`capturas/diagnostico/` en el material auxiliar conserva el diagnóstico de Consulta en escritorio a 1440 px y móvil a 390 px. Las dos capturas muestran el minuto 10 de la réplica 2 reconstruida por SimPy, con una entidad en espera. La prueba verifica también el CSV descargado y que la cronología anterior se cierre al cambiar de estación.

Para regenerar, usa `FLOWLAB_E2E_BASE_URL` con PostgreSQL desechable, define `FLOWLAB_REQUIRE_PERSISTENCE=1` y `FLOWLAB_DIAGNOSTIC_EVIDENCE_DIR` y ejecuta `npm run test:e2e -- tests/e2e/diagnostic.spec.ts`.

## Planes 000 a 002 · Portada y clínica

El material auxiliar en `capturas/planes/antes-2989d92/` contiene 26 capturas, la matriz de estados, resultados de carga y el script `medir.mjs`. La carpeta `001/` contiene la portada con la lectura de 0 min y 18 completadas en escritorio y móvil. `002/` contiene la cola de Consulta, la comparación con cursor común y la copia en el editor. `002/ensayo-tecnico.json` conserva las respuestas verificadas de SimPy y la duración del recorrido automatizado. Las capturas y el análisis se tomaron sobre la instancia desechable.

Para repetir la comparación, apunta `FLOWLAB_E2E_BASE_URL` a la instancia de pruebas y define `FLOWLAB_INTERVALO_REPLAY_EVIDENCE_DIR`. Ejecuta `npm run test:e2e -- tests/e2e/intervalo-replay.spec.ts`. Para el recorrido de portada define `FLOWLAB_INTERVALO_EVIDENCE_DIR` y ejecuta `npm run test:e2e -- tests/e2e/intervalo.spec.ts`.

## Plan 003 · Inspector y edición

`capturas/planes/003/` contiene el editor con Consulta seleccionada a 1440, 1280 y 390 px, una cadena de 12 estaciones con el inspector plegado y `composiciones.json` con anchuras reales, desbordamiento y resultado de axe. Las pruebas `editor-increment.spec.ts` verifican foco ante errores de varias estaciones, historial local de edición y orden de los datos enviados a SimPy.

## Plan 004 · Biblioteca e historial

`capturas/planes/004/` conserva la búsqueda y vista previa de una biblioteca ficticia de 21 proyectos, el historial con ambos roles seleccionados y la comparación restaurada a 390 px. Para repetir con PostgreSQL desechable, define `FLOWLAB_PROJECT_SELECTION_EVIDENCE_DIR`, `FLOWLAB_REQUIRE_PERSISTENCE=1` y `FLOWLAB_E2E_BASE_URL` y ejecuta `npm run test:e2e -- tests/e2e/project-selection.spec.ts`.

## Plan 005 · Colas privadas e impresión

`capturas/planes/005/` guarda la comparación de las colas históricas en escritorio y móvil y un informe de prueba A4, con datos ficticios. El informe incluye una diferencia de horizonte probada contra SimPy y una curva que termina en el minuto 60. Para repetirlo define `FLOWLAB_PRIVATE_ANALYSIS_EVIDENCE_DIR`, activa PostgreSQL de prueba y ejecuta `npm run test:e2e -- tests/e2e/private-analysis.spec.ts tests/e2e/diagnostic.spec.ts` en Chromium.

## Plan 006 · Asistente y casos de la guía

`capturas/planes/006/` conserva el prompt y la respuesta de Ollama, la revisión de cambios completa, la explicación de la ejecución y la guía con las dos respuestas reales de SimPy. `interaccion-real.json` registra la propuesta, el resultado calculado y la explicación. Las pruebas controladas de aclaración e indisponibilidad se conservan en `assistant.spec.ts`.

Para repetir la evidencia, configura PostgreSQL desechable y Ollama con `qwen3:4b-instruct`, activa `FLOWLAB_REQUIRE_PERSISTENCE=1` y `FLOWLAB_REQUIRE_LLM=1` y define `FLOWLAB_INTERVALO_EVIDENCE_DIR` y `FLOWLAB_ASSISTANT_EVIDENCE_DIR`. Ejecuta `npm run test:e2e -- tests/e2e/assistant.spec.ts tests/e2e/intervalo.spec.ts` en Chromium y repite con `FLOWLAB_BROWSER=webkit`.

## Plan 007 · Experimentos operativos

`capturas/planes/007/` conserva el barrido y las metas de la clínica a 1280 y 390 px. `desconexion.json` registra una prueba sobre Compose con 100 000 visitas posibles. Se cerró la solicitud a los 110 ms. Otro usuario recibió `429` mientras el barrido continuaba y `200` al reintentar. El escenario original conservó cero ejecuciones en su historial. La prueba ASGI de 100 000 visitas tardó 0.762 s en esta máquina. Para repetir las capturas usa `FLOWLAB_EXPERIMENT_EVIDENCE_DIR` y `npm run test:e2e -- tests/e2e/experiments.spec.ts` con PostgreSQL desechable.

## Plan 008 · Intercambio de modelos

`capturas/planes/008/` conserva la revisión editable, la confirmación móvil, el JSON exportado y las respuestas de SimPy antes y después de importar el modelo estocástico. Para repetir la evidencia, define `FLOWLAB_MODEL_EXCHANGE_EVIDENCE_DIR` y ejecuta `npm run test:e2e -- tests/e2e/model-exchange.spec.ts` con PostgreSQL desechable.

## Cierre de la primera ronda · Plan 000

`capturas/planes/despues-008/` conserva la matriz de 34 estados y 26 capturas equivalentes a `antes-2989d92/`, con las reglas de axe registradas y sin desbordamiento de página observado. `rendimiento.json` contiene tres muestras frías por ruta. `cursor-traza.json` y `traza-larga.json` conservan la prueba de fluidez y los números de SimPy con su referencia original.

Para repetir, utiliza `capturar.mjs` y `medir.mjs` en `antes-2989d92/`, `traza-larga.mjs` en `despues-001-002/` y las variables `FLOWLAB_MEASURE_URL` y `FLOWLAB_MEASURE_OUTPUT`. Para la suite completa de Chromium usa `FLOWLAB_E2E_BASE_URL`, `FLOWLAB_REQUIRE_PERSISTENCE=1`, Ollama precargado y `FLOWLAB_REQUIRE_LLM=1`. En el ensayo se verificaron 36 pruebas en el barrido general y se repitieron tres tras alcanzar el límite de solicitudes de autenticación. La repetición dirigida pasó con el backend desechable recién iniciado.

## Plan 009 · Pruebas temporales y búsqueda

`capturas/planes/009/` conserva la búsqueda por nombre a 1440 px, una prueba sobre un modelo en edición y una prueba sobre la versión guardada a 1280 px. `editor-trial.spec.ts` compara los dos valores de Consulta, comprueba que el modelo original no cambia y distingue la última de dos estaciones con el mismo nombre en una cadena de doce.

## Plan 010 · Ficha de decisión

`capturas/planes/010/` conserva la actividad del proyecto, la ficha a 390 px y `ficha-decision-a4.pdf`. Se inspeccionaron las tres páginas. El informe incluye la conclusión, los resultados, la gráfica al inicio de la espera y la procedencia. `decisions.spec.ts` comprueba que se recupera el mismo par después de editar el modelo y que la conclusión sigue visible si se elimina una fuente. `test_decisions.py` prueba propiedad, fijación y eliminación frente a PostgreSQL.

## Plan 011 · Portada y modo presentación

`capturas/planes/011/` conserva la portada, los tres momentos a 1280 × 720 px, el resultado a 390 px y el editor abierto desde la demo. `ensayo.json` registra el flujo automatizado con teclado y las dos respuestas originales de SimPy. `presentation.spec.ts` verifica el enlace directo, la pausa, las flechas, Escape, la continuidad del reloj, el regreso al editor y movimiento reducido. `verificacion/` conserva 26 capturas equivalentes, el informe de axe en 34 estados y tres cargas frías por ruta para `7b30f12`.

## FL-16 · 13 de diciembre de 2026

Los originales están en la carpeta auxiliar `capturas/movimiento/`. Para reproducir la revisión con Docker activo en 4173, desde esa carpeta ejecuta `URL=http://127.0.0.1:4173 node revisar.cjs`. El script requiere Playwright y axe del repositorio vecino. `auditoria-final.log` cubre inicio, guía, editor, proyectos y demo en 320, 390, 1280 y 1440 px con movimiento reducido. No hubo desbordamiento horizontal ni infracciones detectadas por axe. Esto no certifica conformidad WCAG. `sector0.png` a `sector4.png` muestran las cinco variantes y `ensayo/ensayo.json` conserva la respuesta de la demo.

Para medir la portada se hicieron tres cargas locales por versión en Chromium a 1280 × 720 con animación. En `antes.txt` y `final-perf.txt` la mediana de la primera pintura con contenido pasó de 80 a 92 ms, el CLS de 0,00014 a 0,00149 y la transferencia de recursos sin HTML de 275 178 a 234 222 bytes. No se observaron tareas de 50 ms o más. La muestra local es insuficiente para atribuir la diferencia a las ilustraciones o predecir tiempos en otros dispositivos.

`final-chromium.log` y `final-webkit.log` registran 21 pruebas por navegador en Docker. Las pruebas unitarias recorren 105 configuraciones de ida y vuelta entre ejemplo y editor. Playwright comprueba las tres capacidades en cinco sectores y verifica por API una transferencia de Salud con dos puestos y llegadas cada siete minutos.

En Chromium con PostgreSQL desechable se comprobaron los 47 casos en tandas. Los registros finales son `grupo1.log` (15 casos y el de Ollama omitido), `pasada2.log` (16), `pasada3.log` (15) y `local-ai.log` (el caso de Ollama en una instancia local separada). La prueba de arrastre falló una vez al usar coordenadas precalculadas. Ahora espera las fuentes y usa la posición actual del control para cada arrastre, sin cambiar las comprobaciones de cancelación, orden ni petición final. La ejecución local no equivale a ejecutar GitHub Actions.

## FL-17 · Recorrido de sustentación

La configuración real de Qwen3 está en [clinicDraft.json](../../frontend/src/clinicDraft.json), con el texto de entrada, la respuesta y el origen. Los valores de referencia de la API son 14 y 18 altas. La interfaz lee las salidas de las dos ejecuciones y conserva la votación opcional exclusivamente en pantalla.

En la verificación local de la ampliación, la copia limpia con PostgreSQL aprobó 76 pruebas de backend, 83 de frontend y 49 de Chromium. La prueba opcional de inferencia en vivo se omitió en la suite. Las seis pruebas focalizadas de presentación pasaron también en WebKit y Chromium contra Docker. Los archivos auxiliares de recorrido contienen las capturas de 1280, 1440, 390 y 320 px, los registros y una copia HTML de respaldo sin conexión. Las 205 pruebas de la presentación corresponden a v1.0.0, antes de añadir los tres casos de FL-17.
