# Planes incrementales de FlowLab

Estos planes cubren las tareas de [Próximas mejoras del sitio](../docs/ROADMAP.md#próximas-mejoras-del-sitio). La referencia de la primera ronda es `2989d92`. Los cuatro puntos completados de diagnóstico siguen registrados en el roadmap. En este índice, los códigos identifican tareas del TODO y cada plan detalla cómo implementarlas y comprobarlas.

| Orden | Incremento | Tareas del TODO | Depende de | Estado |
| --- | --- | --- | --- | --- |
| 000 | [Línea base y comprobaciones](000-verificacion.md) | Q1–Q4 | — | Primera ronda verificada, se repite por incremento |
| 001 | [Portada interactiva y continuidad](001-portada-y-navegacion.md) | F01, F04 | 000 | Verificado en Chromium y WebKit |
| 002 | [Cola y comparación pública](002-clinica-y-sustentacion.md) | F02, F03, F05, F06 | 001 | Verificado en Chromium y WebKit |
| 003 | [Editor, inspector e historial de edición](003-editor.md) | F07–F09 | 002 | Verificado en Chromium y WebKit |
| 004 | [Biblioteca, historial y selección de ejecuciones](004-proyectos-y-ejecuciones.md) | F10, F11 | 003 | Verificado en Chromium, WebKit y PostgreSQL |
| 005 | [Resultados, comparación privada e impresión](005-analisis-privado.md) | F12, F13, F16 | 002, 004 | Verificado en navegador y en PDF A4 |
| 006 | [Revisión del asistente y ejemplos](006-asistente-y-ejemplos.md) | F14, F15 | 003, 005 | Verificado en Chromium, WebKit y Ollama local |
| 007 | [Sensibilidad y objetivos operativos](007-experimentos.md) | F17, F18 | 005 | Verificado en Chromium, WebKit y PostgreSQL |
| 008 | [Intercambio de modelos](008-intercambio.md) | F19 | 003, 004 | Verificado en Chromium, WebKit y PostgreSQL |
| 009 | [Banco de pruebas y navegación del editor](009-banco-de-pruebas.md) | F22, F23 | 003, 007, 008 | Verificado en Chromium y WebKit |
| 010 | [Proyectos y fichas de decisión](010-fichas-de-decision.md) | F24, F25 | 004, 005, 009 | Verificado en Chromium, WebKit y PDF A4 |
| 011 | [Portada y modo presentación](011-modo-presentacion.md) | F20, F21 | 001, 002, 006 | Verificado a 1280 × 720 y en móvil |

### Correspondencia con el TODO

| Tarea | Texto del TODO | Plan |
| --- | --- | --- |
| F01 | Portada que se pueda probar | 001 |
| F02 | Cola visible en el diagrama de la clínica | 002 |
| F03 | Comparación como pantalla principal de la sustentación | 002 |
| F04 | Continuidad entre portada, demo y editor | 001 |
| F05 | Movimiento con una función clara | 002 |
| F06 | Ensayo y evidencia del recorrido | 002 |
| F07 | Inspector y diagrama sincronizados | 003 |
| F08 | Reordenar y deshacer sin perder el hilo | 003 |
| F09 | Parámetros visibles y errores accionables | 003 |
| F10 | Biblioteca para retomar y encontrar | 004 |
| F11 | Historial que lleva a una comparación | 004 |
| F12 | Resultados que llevan a la causa | 005 |
| F13 | Comparación privada con evidencia común | 005 |
| F14 | Asistente más fácil de revisar | 006 |
| F15 | Ejemplos verificables para aprender | 006 |
| F16 | Exportación visual del análisis | 005 |
| F17 | Explorar la sensibilidad a la capacidad | 007 |
| F18 | Evaluar objetivos operativos | 007 |
| F19 | Probar el intercambio de modelos | 008 |
| F20 | Comparación proyectable | 011 |
| F21 | Una portada que cuente el caso en movimiento | 011 |
| F22 | Banco de pruebas en el editor | 009 |
| F23 | Atajos y navegación del lienzo | 009 |
| F24 | Inicio de proyecto orientado a decisiones | 010 |
| F25 | Ficha de decisión que se pueda reproducir | 010 |
| Q1 | Antes y después por pantalla | 000 |
| Q2 | Teclado y accesibilidad | 000 |
| Q3 | Tiempo de carga y respuesta | 000 |
| Q4 | Regresión y procedencia | 000 |

### Uso durante la implementación

Antes de tocar un módulo, contrasta su estado con `2989d92` y con los cambios de los planes previos. Si un cambio previo ya resuelve un paso, ejecuta su comprobación y conserva la solución existente. Sigue las reglas de `AGENTS.md` y usa las guías fijadas en [SKILLS_REGISTRY.md](../docs/SKILLS_REGISTRY.md). En cada incremento registra resultado, evidencias y desviaciones en `docs/PROGRESS.md` y actualiza esta tabla después de verificar todos sus criterios. Las modificaciones de contrato o fórmula requieren actualizar sus especificaciones junto con la implementación. El trabajo se comprueba en local y cualquier publicación sigue el permiso que establece el repositorio.

Los experimentos de los planes 007 y 008 se verifican primero con casos reproducibles. El plan 007 conserva la aprobación explícita del presupuesto y la metodología como hito de diseño previo a habilitar barridos sobre configuraciones propias. Las comprobaciones del 000 se repiten con cada incremento que afecte la superficie correspondiente.
