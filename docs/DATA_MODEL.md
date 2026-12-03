# Modelo de datos

## Primer incremento

`SimulationConfig` representa una solicitud versionada con horizonte, semilla, número de réplicas, llegadas y cadena de estaciones ordenada. Cada estación es un recurso con identificador único dentro del modelo, nombre, capacidad y distribución de servicio. El modelo de entrada y los resultados viven en memoria durante la solicitud. Los campos y cardinalidades están en [API_CONTRACTS.md](API_CONTRACTS.md).

`SimulationResult` agrupa una o más réplicas con semillas individuales y un resumen. Cada réplica tiene exactamente una fila de métricas por estación de entrada. La interfaz conserva temporalmente el modelo y el resultado y descarta el resultado activo al editar parámetros.

## Modelo relacional previsto para PostgreSQL

| Entidad | Identidad y relaciones | Invariante |
| --- | --- | --- |
| Usuario | `user.id` | Identidad única |
| Proyecto | `project.id`, `project.owner_id → user` | Solo el propietario accede o modifica |
| Escenario | `scenario.id`, `scenario.project_id → project` | Identidad estable dentro de un proyecto |
| Versión | `scenario_version.id`, `scenario_version.scenario_id → scenario` | Configuración JSONB validada e inmutable |
| Ejecución | `simulation_run.id`, `simulation_run.version_id → scenario_version` | Semilla, versión del motor, fecha y resultados inmutables |

Las claves foráneas, el aislamiento por propietario y el orden de migraciones se verificarán al implementar persistencia.
