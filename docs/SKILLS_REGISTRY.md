# Registro de skills

| Skill o fuente | Proveniencia fijada | Licencia | Uso y decisión |
| --- | --- | --- | --- |
| Anthropic `frontend-design` | [`6e83444`](https://github.com/anthropics/skills/tree/6e83444ffacecd38b93d1be8381967de84a427f6/skills/frontend-design) | Apache-2.0, `LICENSE.txt` íntegra | Consultada en diseño e implementación. Se conserva una copia original en `../FlowLab_material_auxiliar/skills/frontend-design/`. Existe una copia anterior homónima en el entorno personal. Este proyecto usa la ruta explícita de la copia verificada para evitar descubrimiento duplicado. |
| Google Chrome `modern-web-guidance` | [`9eb7c28`](https://github.com/GoogleChrome/modern-web-guidance/tree/9eb7c2884b645e85d6da1731fcaa96f5146f01a6/skills/modern-web-guidance), edición `2026_11_26-0b45137d`, CLI npm `1.0.3` | Apache-2.0, `LICENSE` original | Instalada en `.agents/skills/modern-web-guidance/`, sin cambios. Consultas de diseño responsivo, tablas, formularios, CSS y anuncios de errores. Objetivo Baseline Widely Available. |
| Codex `skill-creator` y `skill-installer` | [Biblioteca oficial](https://github.com/openai/skills), herramientas incluidas en el entorno | Licencia del catálogo oficial | El instalador incorporó copias fijadas. Skill Creator inicializó y validó la skill local. |
| `flowlab-simulation-review` | [.agents/skills](../.agents/skills/flowlab-simulation-review/SKILL.md), versión en el historial Git de FlowLab | Fuente de FlowLab | Procedimiento acotado a validación científica. [Protocolo y oráculos](evaluations/skill-simulation/PROTOCOL.md). |
| Anthropic `skill-creator` | [`6e83444`](https://github.com/anthropics/skills/tree/6e83444ffacecd38b93d1be8381967de84a427f6/skills/skill-creator) | Según fuente oficial | Referencia de diseño de evaluación, sin instalar otra skill con el mismo identificador. |
| Chrome `modern-web-guidance-src` | [`feb19d9`](https://github.com/GoogleChrome/modern-web-guidance-src/tree/feb19d952e13407b4f924ea4c53aa812818e3157) | Apache-2.0 | Referencia para pares con/sin guía, oráculos, controles del evaluador y pruebas con Playwright. |
| Vercel `react-best-practices`, `web-design-guidelines`, `verification` | [Colección oficial](https://github.com/vercel-labs/agent-skills) y skills del entorno | Según fuente oficial | Criterios de React, revisión y verificación transversal. Sin reinstalación. Se consideró `composition-patterns` y se difiere hasta que emerjan patrones reutilizables en varias pantallas. |

Se prefirieron las dos guías exigidas y la skill de simulación. El resto de las capacidades se cubre con criterios en el repositorio, validadores y pruebas. No se ejecutaron scripts de evaluación de otros repositorios.

## Restauración de las guías originales

Desde la raíz, usa `bash scripts/install-official-skills.sh`. El instalador verifica SHA-256 en la guía de entrada y licencia. Si la instalación existe, verifica los archivos sin reemplazarlos. Los catálogos no se incluyen en el código de la aplicación.

## Herramientas de navegador y MCP

El entorno tiene Playwright, Chrome y la herramienta de navegador de Codex. [Chrome DevTools MCP](https://developer.chrome.com/docs/devtools/agents) permitiría inspeccionar el navegador de pruebas con un perfil separado. [Developer Knowledge MCP](https://developer.chrome.com/docs/modern-web-guidance/get-started#pair-with-the-developer-knowledge-mcp-server) permitiría recuperar documentación oficial y su estado Baseline. Se investigaron las dos integraciones. Las pruebas del incremento usan Playwright y la documentación oficial se consulta directamente. Las credenciales y configuración global se conservan fuera del proyecto.
