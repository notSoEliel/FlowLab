# Historial de cambios

## Laboratorio experimental · 14 de diciembre de 2026

- Cinco experimentos diferenciados, controles por etapa, metas, análisis de variabilidad y comparación de colas en turnos fijos (FL-18 a FL-20).
- El observador de cierre distingue espera y servicio. La clínica conserva 14, 18 y 18 altas. La versión académica sigue disponible en v1.0.0.

## Entrega académica 1.0.0 · 13 de diciembre de 2026

Este corte identifica el conjunto entregable en Git. Las versiones internas de los paquetes y del contrato de simulación mantienen su numeración propia.

- La portada permite comparar cinco sectores y llevar el modelo elegido al editor. La clínica incorpora una reproducción de la cola y una predicción opcional antes de revelar el resultado (FL-10 y FL-16).
- El editor recupera borradores en el navegador, permite duplicar una versión guardada o crear una alternativa y admite intercambio de modelos JSON (FL-12 y FL-13).
- La comparación recupera los parámetros históricos, superpone colas y permite guardar fichas de decisión. Los experimentos prueban rangos de capacidad y objetivos por réplica (FL-11).
- Resultados muestra la cola por estación y réplica y permite exportar datos en CSV (FL-14 y FL-15).
- El [registro de requisitos](docs/BACKLOG.md) conecta los 16 casos con sus issues retrospectivos, pruebas y cambios. La [guía de evaluación](docs/ACADEMIC_DELIVERY.md) identifica las doce evidencias.

## 0.4.0 · 3 de diciembre de 2026

- Borradores de procesos en español, con salida validada, revisión editable y confirmación explícita.
- Explicación de ejecuciones guardadas con observaciones, inferencias e hipótesis pendientes de simular.
- Integración opcional mediante MCP privado y Ollama con el Qwen3 de 4B probado. El editor manual funciona sin el proveedor.
- Oráculos reproducibles para los borradores, los resultados de SimPy y los casos de proveedor desactivado.

## 0.3.0 · 3 de diciembre de 2026

- Comparación privada de dos ejecuciones guardadas, con diferencias por indicador y por estación.
- Intervalo aproximado del 95 % para la diferencia de rendimiento cuando las réplicas permiten estimarlo. La interfaz explica cuándo la comparación es descriptiva.
- Historial de ejecuciones del proyecto paginado para comparar versiones anteriores.

## 0.2.0 · 3 de diciembre de 2026

- Cuentas locales con sesiones revocables y proyectos privados en PostgreSQL.
- Escenarios guardados, versiones inmutables e historial recuperable.
- Protección contra sobrescritura concurrente y separación de recursos por propietario.
- Arranque en Compose con migraciones Alembic y base desechable para CI.

## 0.1.0 · 3 de diciembre de 2026

- Editor visual de procesos lineales en español con parámetros de estaciones, llegadas y replicaciones.
- API FastAPI con validación estricta y motor SimPy reproducible. Los resultados incluyen indicadores agregados, colas y utilización.
- Corrección de la frontera temporal decimal tras una revisión independiente.
- Controles accesibles y resultados adaptables. Pruebas en Chromium y WebKit contra la aplicación en Docker.
- Configuración de calidad, registro de skills y evidencia del primer uso de IA en el ciclo de ingeniería.
