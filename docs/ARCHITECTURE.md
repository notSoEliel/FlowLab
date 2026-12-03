# Arquitectura

El frontend React con TypeScript y Vite construye una configuración lineal versionada. En el navegador, React Flow muestra las estaciones y su orden. El navegador solo llama a la API del mismo origen.

```mermaid
flowchart LR
  U["Analista"] --> UI["React · editor y resultados"]
  UI -->|"POST /api/simulations"| API["FastAPI · API y validación"]
  API --> SIM["SimPy · motor y métricas"]
  SIM --> API --> UI
```

El backend es un monolito modular con contratos Pydantic, lógica de SimPy independiente y un adaptador HTTP. El motor no tiene dependencias de navegador, base de datos ni proveedor de IA. El proxy de desarrollo y el de contenedor conservan rutas relativas. El contenedor del backend queda dentro de la red de Compose.

## Evolución del MVP

- Persistencia con PostgreSQL, SQLAlchemy y Alembic. Proyecto, escenario y ejecución serán recursos propios. Cada ejecución guardará una instantánea inmutable con versión y semilla.
- El módulo opcional de IA generará un borrador validado, que el usuario puede editar y confirmar. Recibirá métricas numéricas en una operación independiente para producir explicaciones. Los prompts no otorgan permisos ni capacidad de ejecutar código.
- Para comparar escenarios se conservará la versión de cada configuración, unidad, número de réplicas y semilla. Se evaluará utilizar números aleatorios comunes para comparar alternativas con el mismo conjunto de llegadas.

El [diagrama original](design/Arquitectura_Alto_Nivel.drawio) refleja el alcance aprobado. Este documento representa lo implementado y su evolución prevista.
