# Arquitectura

El frontend React con TypeScript y Vite construye una configuración lineal versionada. En el navegador, React Flow muestra las estaciones y su orden. El navegador solo llama a la API del mismo origen.

```mermaid
flowchart LR
  U["Analista"] --> UI["React · editor y resultados"]
  UI -->|"Mismo origen"| N["Nginx · proxy local"]
  N -->|"HTTP interno"| API["FastAPI · API y validación"]
  API --> SIM["SimPy · motor y métricas"]
  API --> DB["PostgreSQL · cuentas, proyectos, versiones e historial"]
  API -->|"JSON-RPC por stdio"| MCP["Servidor MCP privado · salida estructurada"]
  MCP -->|"API local"| LLM["Ollama · Qwen3 4B"]
```

El backend es un monolito modular con contratos Pydantic, lógica de SimPy independiente y un adaptador HTTP. El motor no tiene dependencias de navegador, base de datos ni proveedor de IA. El proxy de desarrollo y el de contenedor conservan rutas relativas. El módulo de persistencia usa SQLAlchemy y Psycopg con PostgreSQL. Alembic versiona el esquema. El backend y la base quedan en la red interna de Compose.

## Asistente y comparación

- El asistente opcional usa MCP sobre stdio. FastAPI inicia un subproceso de vida corta y lo invoca mediante el SDK oficial de MCP. La herramienta privada selecciona un prompt versionado y solicita JSON restringido a Ollama. FastAPI valida la configuración y el usuario decide si la aplica. La interpretación toma datos de una ejecución privada, y el modelo solo puede seleccionar referencias de su catálogo calculado.
- La comparación usa las versiones y los resultados inmutables. En la misma ventana y con el mismo motor, permite estimar el intervalo aproximado de rendimiento con pares de semillas iguales o con muestras de semillas disjuntas.

El [diagrama original](design/Arquitectura_Alto_Nivel.drawio) conserva el planteamiento de Eliel. El diagrama de este documento representa el sistema final. Cambió la llamada genérica al LLM por un puente MCP para Ollama local. Los gráficos usan componentes de React y CSS con escalas, valores numéricos y tablas semánticas.
