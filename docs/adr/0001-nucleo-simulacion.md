# ADR 0001 · Núcleo simulable y verificable

Estado: aceptado para el incremento 1.

Se mantiene FastAPI y SimPy del diagrama presentado. Python 3.12 y Node 24 están disponibles localmente. Vite usa TypeScript estricto y produce un bundle con objetivo Baseline Widely Available. CSS Grid, controles nativos y la información tabular constituyen el respaldo del canvas interactivo.

Se modela la cadena por un arreglo ordenado en lugar de un grafo arbitrario. Un orden explícito representa todas las rutas del alcance inicial, admite validación simple y permite probar el motor sin navegador. Se evaluará una nueva versión de contrato para bifurcaciones.

Se entrega primero una ejecución síncrona y acotada, sin servicios externos. Así se puede contrastar la lógica con resultados analíticos antes de fijar la persistencia, permitir concurrencia de usuarios o integrar un LLM. Antes de hospedarlo para terceros se requieren autenticación, cuotas, rate limiting y límites de ejecución.
