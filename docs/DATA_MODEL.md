# Modelo de datos

## Configuración y resultados de la simulación

`SimulationConfig` representa una solicitud versionada con horizonte, semilla, número de réplicas, llegadas y cadena ordenada de estaciones. Cada estación tiene un identificador único dentro del modelo, nombre, capacidad y distribución de servicio. `SimulationResult` agrupa las réplicas, sus semillas, el resumen y una fila de métricas por estación en cada réplica. [Contrato HTTP](API_CONTRACTS.md)

El modo manual conserva el borrador y el resultado temporal del navegador. El modo guardado vincula cada ejecución a un escenario y a la configuración exacta con que se calculó.

## Modelo relacional

| Tabla | Relaciones e índices | Invariante |
| --- | --- | --- |
| `accounts` | Correo normalizado único | El hash Argon2id representa la credencial de la cuenta |
| `account_sessions` | Cuenta, índice de expiración y resumen del token como clave | Una sesión debe existir y estar vigente |
| `projects` | Propietario y fecha de edición | Solo el propietario accede o modifica |
| `scenarios` | Proyecto y fecha de edición | Su identidad se conserva entre versiones |
| `scenario_versions` | Escenario y número de revisión únicos | Configuración JSONB validada e inmutable |
| `simulation_runs` | Versión del escenario y fecha de ejecución | Versión de motor y resultados inmutables, con la semilla consultable |

```mermaid
erDiagram
    ACCOUNTS ||--o{ ACCOUNT_SESSIONS : "inicia"
    ACCOUNTS ||--o{ PROJECTS : "posee"
    PROJECTS ||--o{ SCENARIOS : "contiene"
    SCENARIOS ||--|{ SCENARIO_VERSIONS : "versiona"
    SCENARIO_VERSIONS ||--o{ SIMULATION_RUNS : "reproduce"
```

Para guardar una revisión nueva, la aplicación comprueba la versión esperada y serializa la escritura del escenario. La lectura del historial atraviesa la relación de proyecto del usuario autenticado. Borrar un proyecto o escenario elimina sus descendientes mediante las claves foráneas. Actualizar un escenario conserva las configuraciones de las ejecuciones anteriores.
