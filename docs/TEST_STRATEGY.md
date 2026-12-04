# Estrategia de verificación

1. Pytest comprueba casos deterministas, reproducción, límites de entrada y la API. En el caso de una estación con llegadas cada 2 min y servicio de 3 min, horizonte 12 min, admite 6, completa 3 y deja 3 pendientes. El throughput es 15 entidades/h, la espera promedio de las completadas es 1 min y el uso del recurso es 100 %.
2. Vitest verifica comportamiento puro del frontend donde existan transformaciones o validaciones. ESLint, TypeScript estricto y Ruff cubren calidad estática.
3. Playwright ejecuta el navegador contra la API real para editar una estación y comprobar la respuesta matemática. Incluye error recuperable, navegación por teclado y experiencia a 1280, 1440 y 390 px. El escaneo axe apoya la inspección manual y no equivale por sí solo a conformidad WCAG.
4. La CI ejecuta esas comprobaciones con dependencias bloqueadas, auditoría de paquetes y detección de secretos. Los reportes con evidencia real están en `docs/evidence/`.

## Persistencia

La suite de proyecto utiliza PostgreSQL real en un servicio desechable. La integración de navegador habilita las pruebas de cuentas e historial con `FLOWLAB_REQUIRE_PERSISTENCE=1`. Verifica sesión, modificación de proyectos, conflicto de versión, regreso al historial y separación de dos cuentas. El reinicio de contenedores con el mismo volumen comprueba que la persistencia trasciende los procesos de la aplicación.

## Asistente

Las pruebas deterministas comprueban el intercambio MCP con un sustituto HTTP aislado de Ollama, los límites del proveedor, la autorización y los esquemas. `test_assistant.py` contrasta observaciones con datos de SimPy y rechaza hechos fuera del catálogo. `test_storage.py` verifica respuestas de acceso y que la simulación manual permanece disponible.

El recorrido real se habilita con `FLOWLAB_REQUIRE_LLM=1` en una instancia desechable con Ollama. Playwright confirma que aplicar un borrador no emite una solicitud de simulación ni guarda un escenario. Guarda y simula después con acciones explícitas, contrasta la salida de SimPy y verifica la explicación en el navegador. El [runner de evaluación](evaluations/assistant/README.md) comprueba descripciones completas, parámetros ausentes, límites del MVP y resistencia ante una instrucción fuera de contexto.
