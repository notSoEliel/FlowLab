# Entrega de FlowLab

Eliel García · 1GS242 · 14 de diciembre de 2026  
Universidad Tecnológica de Panamá · Tópicos Especiales II

## Cómo revisar el proyecto

El [repositorio de FlowLab](https://github.com/notSoEliel/FlowLab) requiere acceso a GitHub. Con una cuenta autorizada, ejecuta `gh repo clone notSoEliel/FlowLab`, entra en `FlowLab` e inicia Docker. Ejecuta `bash scripts/dev-up.sh` y abre [el laboratorio](http://127.0.0.1:4173/#laboratorio). El experimento de manufactura del [README](../README.md) permite comprobar los resultados sin cuenta de la aplicación.

## Evidencias de los doce elementos de la guía

| Elemento | Dónde comprobarlo |
| --- | --- |
| Repositorio Git con ramas | [Ramas](https://github.com/notSoEliel/FlowLab/branches/all). La versión integrada está en `main`. |
| Issues | [Registro FL-01 a FL-16](BACKLOG.md) e [issue de preparación](https://github.com/notSoEliel/FlowLab/issues/1). |
| Commits identificables | [Historial](https://github.com/notSoEliel/FlowLab/commits/main/). Contrastar el autor Git con las intervenciones reales del [registro de IA](AI_DEVELOPMENT_LOG.md). |
| PR o equivalente | [PR de documentación](https://github.com/notSoEliel/FlowLab/pulls?q=is%3Apr+head%3Adocs%2Fentrega-academica) y [revisión del primer incremento](evidence/REVIEW_FL_01.md). Las primeras cuatro integraciones fueron locales. |
| Pruebas automatizadas | [Flujo de CI](../.github/workflows/checks.yml), [ejecución verificada](https://github.com/notSoEliel/FlowLab/actions/runs/49086692171) y [Playwright](../tests/e2e/). |
| Historial de cambios | [Cambios por versión](../CHANGELOG.md). |
| Pruebas unitarias | [Motor en Pytest](../backend/tests/test_simulation.py) y [modelo del editor en Vitest](../frontend/src/simulation.test.ts). |
| Modelo de datos | [Diagrama relacional](DATA_MODEL.md) y [migraciones](../backend/migrations/versions/). |
| Arquitectura final | [Diseño de partida](design/Arquitectura_Alto_Nivel.drawio) y [arquitectura implementada](ARCHITECTURE.md). |
| README | [Instalación, ejemplos y controles](../README.md). |
| AI Development Log | [Decisiones y verificaciones](AI_DEVELOPMENT_LOG.md), [roles](AGENT_WORKFLOW.md) y [skills](SKILLS_REGISTRY.md). |
| Especificaciones | [Resultado esperado](OUTCOME.md), [arquitectura](ARCHITECTURE.md), [reglas del motor](SIMULATION_SPEC.md), [API](API_CONTRACTS.md), [aceptación](REQUIREMENTS.md), [IA](AI_DEVELOPMENT_LOG.md) y [trazabilidad](TRACEABILITY_MATRIX.md). |

## Conceptos del semestre

| Laboratorios | Aplicación en FlowLab |
| --- | --- |
| 1–4 · Modalidades de asistencia | Revisión de sugerencias, iteraciones de chat, cambios con contexto de repositorio y comprobación de la vista en navegador. Se usó Codex y la aplicación local. |
| 5 · Local y privado | Inferencia Qwen3 en Ollama con nube desactivada en la verificación final. |
| 6 · Contexto fundamentado | El principio se aplica con resultados inmutables y un catálogo determinista. La búsqueda vectorial queda fuera del alcance porque la ejecución ya tiene un identificador. |
| 7–8 · MCP y agentes | Servidor MCP y cliente reales por stdio. Los agentes se usan en ingeniería. El flujo del producto tiene operaciones acotadas y explícitas. |
| 9–11 · Skills, agente de repositorio y defensa de prompts | Skills oficiales fijadas, skill propia evaluada, cambios con pruebas y restricción de referencias y salidas. |
| 12–13 · Ramas y desarrollo por especificaciones | Ramas y merges revisados en Git local. Los criterios, contratos y casos analíticos preceden a la integración. |
| 14–15 · Flujo estructurado y reglas de decisión | El LLM propone JSON. Las validaciones deterministas y el usuario gobiernan su aplicación. La comparación de escenarios usa réplicas y supuestos explícitos. |
| 16 · Planificación, implementación, revisión e integración | Agentes con objetivos separados, verificación independiente, workflow de GitHub Actions y entrega Git verificable. La ejecución remota y los ensayos locales se registran por separado. |

## Demo

Abre FlowLab, carga el ejemplo de atención ambulatoria, simula y localiza la cola de Consulta. Cambia su capacidad de uno a dos recursos y ejecuta de nuevo. Para explicar un resultado o comparar escenarios, usa ejecuciones guardadas de un proyecto. Cuando se muestre el asistente, revisa la propuesta con el usuario antes de aplicarla y ejecuta SimPy con una acción separada.
