# Registro de requisitos e issues

El seguimiento inicial se hizo en el repositorio local. El 13 de diciembre se documentaron en GitHub los requisitos ya implementados. Las fechas de cierre de estos issues reflejan esa revisión retrospectiva. Las fechas de implementación constan en Git. La [preparación de la entrega](https://github.com/notSoEliel/FlowLab/issues/1) se abrió antes del cambio documental.

Los [criterios de aceptación](REQUIREMENTS.md) describen el comportamiento exigido. La [matriz de trazabilidad](TRACEABILITY_MATRIX.md) identifica módulos y pruebas adicionales. Cada fila enlaza un cambio representativo y un archivo de pruebas.

| Requisito | Comportamiento | Issue | Cambio | Verificación |
| --- | --- | --- | --- | --- |
| FL-01 | Editar estaciones y capacidad | [#2](https://github.com/notSoEliel/FlowLab/issues/2) | [`abaced3`](https://github.com/notSoEliel/FlowLab/commit/abaced3e9249e2016306294899ad362d7e98498f) | [workspace.spec.ts](../tests/e2e/workspace.spec.ts) |
| FL-02 | Simular con semillas y réplicas reproducibles | [#3](https://github.com/notSoEliel/FlowLab/issues/3) | [`abaced3`](https://github.com/notSoEliel/FlowLab/commit/abaced3e9249e2016306294899ad362d7e98498f) | [test_simulation.py](../backend/tests/test_simulation.py) |
| FL-03 | Medir esperas, colas y utilización | [#4](https://github.com/notSoEliel/FlowLab/issues/4) | [`abaced3`](https://github.com/notSoEliel/FlowLab/commit/abaced3e9249e2016306294899ad362d7e98498f) | [workspace.spec.ts](../tests/e2e/workspace.spec.ts) |
| FL-04 | Recuperar la simulación tras un error | [#5](https://github.com/notSoEliel/FlowLab/issues/5) | [`abaced3`](https://github.com/notSoEliel/FlowLab/commit/abaced3e9249e2016306294899ad362d7e98498f) | [workspace.spec.ts](../tests/e2e/workspace.spec.ts) |
| FL-05 | Guardar proyectos privados y versiones | [#6](https://github.com/notSoEliel/FlowLab/issues/6) | [`5cfddd2`](https://github.com/notSoEliel/FlowLab/commit/5cfddd208bb171a53ce35439b102c612acf9a6ea) | [projects.spec.ts](../tests/e2e/projects.spec.ts) |
| FL-06 | Revisar un borrador generado mediante MCP | [#7](https://github.com/notSoEliel/FlowLab/issues/7) | [`5aadec9`](https://github.com/notSoEliel/FlowLab/commit/5aadec92e2f8140cc42c62cb4af3a89157b4bc6f) | [assistant.spec.ts](../tests/e2e/assistant.spec.ts) |
| FL-07 | Comparar ejecuciones guardadas | [#8](https://github.com/notSoEliel/FlowLab/issues/8) | [`fe7ac96`](https://github.com/notSoEliel/FlowLab/commit/fe7ac96ed01fda676d203d844218e52250f43cfa) | [comparison.spec.ts](../tests/e2e/comparison.spec.ts) |
| FL-08 | Explicar resultados con IA local | [#9](https://github.com/notSoEliel/FlowLab/issues/9) | [`5aadec9`](https://github.com/notSoEliel/FlowLab/commit/5aadec92e2f8140cc42c62cb4af3a89157b4bc6f) | [assistant.spec.ts](../tests/e2e/assistant.spec.ts) |
| FL-09 | Navegar por teclado y consultar resultados en móvil | [#10](https://github.com/notSoEliel/FlowLab/issues/10) | [`abaced3`](https://github.com/notSoEliel/FlowLab/commit/abaced3e9249e2016306294899ad362d7e98498f) | [workspace.spec.ts](../tests/e2e/workspace.spec.ts) |
| FL-10 | Reproducir la cola de la clínica sin cuenta | [#11](https://github.com/notSoEliel/FlowLab/issues/11) | [`1218ddb`](https://github.com/notSoEliel/FlowLab/commit/1218ddbca16d229465d1c3e021805e5e0660a2b1) | [presentation.spec.ts](../tests/e2e/presentation.spec.ts) |
| FL-11 | Identificar qué cambió entre escenarios | [#12](https://github.com/notSoEliel/FlowLab/issues/12) | [`762d9fe`](https://github.com/notSoEliel/FlowLab/commit/762d9fe77f5b995574f2ca9ca29dd07faa1daf25) | [comparison.spec.ts](../tests/e2e/comparison.spec.ts) |
| FL-12 | Recuperar borradores en el navegador | [#13](https://github.com/notSoEliel/FlowLab/issues/13) | [`2886a49`](https://github.com/notSoEliel/FlowLab/commit/2886a4999b924e8214812c673a6db48ba27582ba) | [editor-projects.spec.ts](../tests/e2e/editor-projects.spec.ts) |
| FL-13 | Duplicar escenarios y guardar alternativas | [#14](https://github.com/notSoEliel/FlowLab/issues/14) | [`2886a49`](https://github.com/notSoEliel/FlowLab/commit/2886a4999b924e8214812c673a6db48ba27582ba) | [editor-projects.spec.ts](../tests/e2e/editor-projects.spec.ts) |
| FL-14 | Inspeccionar la cronología de una cola | [#15](https://github.com/notSoEliel/FlowLab/issues/15) | [`2989d92`](https://github.com/notSoEliel/FlowLab/commit/2989d924e05a0229732ac852dec64c272586969a) | [diagnostic.spec.ts](../tests/e2e/diagnostic.spec.ts) |
| FL-15 | Exportar indicadores por réplica a CSV | [#16](https://github.com/notSoEliel/FlowLab/issues/16) | [`2989d92`](https://github.com/notSoEliel/FlowLab/commit/2989d924e05a0229732ac852dec64c272586969a) | [diagnostic.spec.ts](../tests/e2e/diagnostic.spec.ts) |
| FL-16 | Experimentar con cinco sectores desde la portada | [#17](https://github.com/notSoEliel/FlowLab/issues/17) | [`1ffafb5`](https://github.com/notSoEliel/FlowLab/commit/1ffafb5b543f4fd999d44ff8a104398293acc632) | [movement.spec.ts](../tests/e2e/movement.spec.ts) |

## Laboratorio del 14 de diciembre

Estos issues se crearon antes del desarrollo, con criterios de aceptación en el registro de [requisitos](REQUIREMENTS.md).

- [#19 · FL-18](https://github.com/notSoEliel/FlowLab/issues/19) cubre fenómenos y trazas en 865b9a3 y 12b8954.
- [#20 · FL-19](https://github.com/notSoEliel/FlowLab/issues/20) cubre controles y comparación en 7dc4341.
- [#21 · FL-20](https://github.com/notSoEliel/FlowLab/issues/21) cubre regresiones y revisión visual en 7dc4341 y el [registro de IA](AI_DEVELOPMENT_LOG.md).
