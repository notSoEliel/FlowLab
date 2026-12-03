# Evaluación de flowlab-simulation-review

El objetivo es medir si la guía mejora revisiones sobre métricas de eventos discretos. Se evalúan respuestas sobre casos sintéticos, independientes del código de la aplicación. La corrección del motor se verifica con sus propias pruebas.

1. Congelar los casos A y B, el oráculo y esta guía. Reservar C hasta que la guía elegida quede congelada. Mantener el oráculo fuera de los insumos entregados a quien resuelve.
2. Lanzar una pareja de sesiones nuevas con el mismo modelo, límites y tareas. Dar a una sesión la guía y a la otra solo `task-fixtures.md` sin el bloque C. Cuando ambas usan el mismo checkout compartido, pasar por mensaje el texto necesario y pedir que no lean otros archivos para evitar contaminación. Repetir C con una pareja nueva cuando haya capacidad.
3. Guardar las salidas JSON originales con identificadores opacos. Ejecutar `python3 docs/evaluations/skill-simulation/grade.py <salida.json>`. Un evaluador que desconozca qué sesión recibió la guía revisa la explicación, la detección de discrepancias, la separación entre cálculo y ejecución, y posibles falsos positivos. Revelar el mapa después de cerrar la puntuación.
4. Comparar criterios aprobados por caso y hallazgos cualitativos. Conservar modelo y condiciones observables. Si ambos modos empatan, documentar el techo de la prueba. Considerar un caso nuevo para distinguirlos sin retirar la reserva ni modificar los criterios retrospectivamente. Cambiar la guía solo si hay un defecto atribuible a su procedimiento y verificar regresiones con los mismos casos.

## Calibración

En A solo terminan las entidades que salen en t=2 y t=4. Sus esperas son 0 y 1. La ocupación de la cola por cada minuto es `[0, 1, 1, 2, 2, 3]`. La carga del servidor se mantiene en 100 %. En B se ponderan las medias por 1, 3 y 0 completadas. Las tres tasas cuentan en la media y la desviación muestral. En C, ambos servidores están ocupados desde t=1. La cola contiene una entidad durante `[2, 5)`. Los cambios transitorios sin duración en t=3 o t=4 quedan fuera del pico.

Calibrar `grade.py` con el oráculo como control positivo, un artefacto vacío por caso como control negativo y al menos una respuesta parcialmente correcta. Si se detecta un error del oráculo, versionar la corrección y recalibrar antes de usarla. El protocolo adapta los ensayos pareados de [Anthropic Skill Creator](https://github.com/anthropics/skills/blob/6e83444ffacecd38b93d1be8381967de84a427f6/skills/skill-creator/SKILL.md) y la calibración con soluciones de referencia de [Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance-src/blob/feb19d952e13407b4f924ea4c53aa812818e3157/README.md#evals-to-prove-this-works-well). El repositorio usa el validador nativo de [Codex Skill Creator](https://developers.openai.com/codex/skills).

El 3 de diciembre de 2026, `quick_validate.py` validó la estructura de la skill. El control positivo aprobó A 9/9, B 7/7 y C 9/9. Las respuestas vacías obtuvieron A 0/9, B 0/7 y C 0/9. Dos controles mixtos obtuvieron A 1/9 y B 1/7. El segundo control aceptó el campo explícito `null` y rechazó el booleano `false`. También se contrastó la desviación de B con `statistics.stdev`. Estos resultados validan el instrumento de puntuación.

## Ejecución del 3 de diciembre de 2026

| Pareja | Sin guía | Con guía |
| --- | --- | --- |
| A+B | [R17](runs/R17.json), 16/16 | [R39](runs/R39.json), 16/16 |
| C reservado | [R28](runs/R28.json), 9/9 | [R52](runs/R52.json), 9/9 |

Cuatro subagentes nuevos recibieron las tareas y trabajaron sin herramientas. Las sesiones se ejecutaron en pares sucesivos por disponibilidad de slots. El revisor cualitativo recibió los identificadores y el contenido de las salidas sin el mapa de condiciones. Observó que R39 y R52 explicitaron la conservación de entidades y el origen manual del cálculo. R28 aportó las horas exactas de salida. Todas las respuestas fueron numéricamente correctas.

Se conserva la versión inicial como lista de revisión. El experimento tiene dos pares y un techo de puntuación, por lo que no permite estimar mejora numérica, ahorro de tokens ni productividad. El beneficio observado en las explicaciones es cualitativo.
