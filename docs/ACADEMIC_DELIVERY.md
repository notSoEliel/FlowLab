# Entrega de FlowLab

Eliel García · 1GS242 · 14 de diciembre de 2026  
Universidad Tecnológica de Panamá · Tópicos Especiales II

Teams fija el vencimiento a las 17:30 del 14 de diciembre de 2026, hora de Panamá. La guía adjunta `DSaIA-ProyectoFinal-1GS242.pdf` indica el 16 de diciembre a las 17:30. Se toma la fecha de Teams. La sustentación se indica para el 14 de diciembre de 18:30 a 20:30 en el salón 3-418.

## Elementos del repositorio

El requisito registrado es un repositorio Git. El archivo `FlowLab.bundle` es una opción de empaquetado propuesta por Codex para conservar el historial sin conexión. No consta que el profesor haya aprobado este formato de entrega.

Para revisar la copia local, ejecuta `git clone FlowLab.bundle FlowLab` y abre el README en la carpeta clonada. El bundle conserva ramas, etiquetas e historial. La versión de la sustentación está en `feature/intervalo-navegacion`.

| Elemento de la guía | Ubicación |
| --- | --- |
| Git con ramas y commits identificables | Historial del repositorio. `git log --all --graph --format='%h %an %s'` y `git branch -a` tras clonar. Las contribuciones de Eliel y las de Codex se atribuyen en el AI Development Log. |
| Issues | [Registro local FL-01 a FL-09](BACKLOG.md), [criterios](REQUIREMENTS.md) y [verificación](TRACEABILITY_MATRIX.md). |
| PR o equivalente | Ramas de implementación, revisiones documentadas y commits de integración en `main`. `git log --first-parent --merges --oneline main` identifica las integraciones. |
| Historial de cambios y README | [CHANGELOG.md](../CHANGELOG.md) y [README.md](../README.md). |
| Pruebas unitarias y automatizadas | [Estrategia y comandos](TEST_STRATEGY.md), `backend/tests`, `frontend/src/simulation.test.ts`, `tests/e2e` y `.github/workflows/checks.yml`. |
| Modelo de datos | [Modelo relacional y de simulación](DATA_MODEL.md). |
| Arquitectura | [Diagrama original](design/Arquitectura_Alto_Nivel.drawio) y [diagrama final](ARCHITECTURE.md). |
| AI Development Log | [Participación, revisiones y resultados](AI_DEVELOPMENT_LOG.md). |
| Specs | [Outcome](OUTCOME.md), [requisitos](REQUIREMENTS.md), [reglas y métricas](SIMULATION_SPEC.md), [API](API_CONTRACTS.md) y [seguridad](SECURITY.md). |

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
| 16 · Planificación, implementación, revisión e integración | Agentes con objetivos separados, verificación independiente, workflow de GitHub Actions y entrega Git verificable. Los checks se ejecutaron localmente. |

## Demo

Abre FlowLab, carga el ejemplo de atención ambulatoria, simula y localiza la cola de Consulta. Cambia su capacidad de uno a dos recursos y ejecuta de nuevo. Para explicar un resultado o comparar escenarios, usa ejecuciones guardadas de un proyecto. Cuando se muestre el asistente, revisa la propuesta con el usuario antes de aplicarla y ejecuta SimPy con una acción separada.
