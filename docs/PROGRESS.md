# Progreso de FlowLab

## 3 de diciembre de 2026 · Primer flujo vertical

Estado: editor y motor integrados en local. Se implementaron FL-01 a FL-04 y las verificaciones definidas para FL-09. El editor maneja procesos lineales, sus parámetros y resultados de SimPy obtenidos por la API. El trabajo queda registrado en la rama local `feature/fl-01-workspace-simulation` y se integra mediante una revisión y un merge local.

| Control | Resultado observado |
| --- | --- |
| Pytest y Ruff | 22 pruebas; análisis y formato correctos. Cobertura de líneas del backend 219/222 en el informe opcional. |
| Vitest, TypeScript, ESLint y Vite | 7 pruebas, tipos estrictos correctos, lint sin errores y build completo. |
| Playwright contra Docker | 7 pruebas en Chromium y 7 en WebKit. Ejecución, reordenamiento, recuperación, foco y resultados a tres tamaños. |
| Accesibilidad | axe sin hallazgos en las reglas ejecutadas a 1280, 390 y 320 px. Se verificó el flujo y el foco con teclado. El resultado se limita a la superficie probada. |
| Paquetes y secretos | npm audit y pip-audit sin vulnerabilidades conocidas al ejecutar; gitleaks sin hallazgos en el historial local. |
| SonarQube Community Build | Análisis local ejecutado. La observación sobre el PRNG corresponde al uso deliberado de semillas para simulación, y queda registrada sin ocultarla. El nuevo análisis confirmó únicamente `python:S2245`. SonarQube devolvió Quality Gate OK sin condiciones evaluadas en la línea base. |

El reloj decimal corrigió la clasificación de eventos exactamente en el horizonte. Un caso determinista anterior contaba once llegadas en vez de diez con intervalos de una décima de minuto. El cambio quedó cubierto por pruebas de regresión y contraste independiente.

El siguiente incremento incorporará PostgreSQL, migraciones, usuarios, proyectos e historial, con pruebas de acceso por propietario. La comparación de escenarios y la IA generativa del producto quedan en la [hoja de ruta](ROADMAP.md). El flujo de GitHub Actions está configurado localmente. La publicación del repositorio y la entrega en Teams requieren autorización. La aplicación está disponible solo en el entorno local.
