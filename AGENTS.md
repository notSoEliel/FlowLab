# FlowLab

El objetivo de compatibilidad web del proyecto es **Baseline Widely Available**. El editor se diseña para escritorio y ofrece controles manejables por teclado. Los resultados también deben funcionar en pantallas pequeñas.

- Lee `docs/REQUIREMENTS.md` y el contrato en `docs/API_CONTRACTS.md` antes de cambiar un flujo. Define la prueba de aceptación antes de implementar.
- Antes de diseñar o cambiar la interfaz, consulta las dos skills oficiales fijadas en `docs/SKILLS_REGISTRY.md`. Consulta las guías de Chrome que correspondan al cambio antes de escribir CSS o JavaScript de plataforma.
- Conserva la semántica de `docs/SIMULATION_SPEC.md`. Si cambia una métrica, versiona el contrato y añade un caso analítico o un invariante que compruebe el cambio.
- SimPy calcula resultados. La IA del producto solo puede proponer configuraciones e interpretar resultados existentes. La API valida las propuestas y el usuario confirma antes de simular.
- Mantén contratos, documentación y pruebas consistentes. Antes de integrar, ejecuta las comprobaciones en `README.md` y registra evidencia real en el AI Development Log.
- Mantén los secretos fuera del repositorio. Usa datos ficticios en pruebas y capturas. El despliegue público y la entrega en Teams requieren autorización.
