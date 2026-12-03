# Contrato de la API del simulador

La API es JSON y los tiempos se expresan en minutos. Los recursos se representan mediante estaciones en el orden de la cadena.

- `GET /api/health` devuelve `{"status":"ok"}`.
- `POST /api/simulations` devuelve los indicadores de una ejecución. `GET /docs` y `GET /openapi.json` documentan el esquema desde el puerto directo de FastAPI en desarrollo.

Una solicitud mínima:

```json
{
  "schema_version": 1,
  "horizon_minutes": 12,
  "seed": 17,
  "replications": 1,
  "arrivals": {"interval": {"kind": "constant", "minutes": 2}, "limit": 6},
  "stations": [
    {"id": "revision", "name": "Revisión", "capacity": 1, "service": {"kind": "constant", "minutes": 3}}
  ]
}
```

Una distribución constante indica `{"kind":"constant","minutes":3}`. La distribución exponencial usa `{"kind":"exponential","mean_minutes":3}`. Si el intervalo es `null`, no hay llegadas.

| Campo | Restricción |
| --- | --- |
| Horizonte y parámetros temporales | 0,001 a 10 080 minutos |
| Semilla | Entero de 0 a 4 294 967 295 |
| Límite de llegadas | Entero de 0 a 5 000 |
| Estaciones | Entre 1 y 12. ID único de 1 a 64 caracteres, limitado a letras ASCII, números, guion y guion bajo. Nombre de 1 a 80 caracteres tras recorte |
| Capacidad por estación | Entero de 1 a 64 |
| Replicaciones | Entero de 1 a 32 |
| Trabajo por solicitud | Hasta 100 000 visitas planificadas (límite × estaciones × replicaciones) si hay llegadas habilitadas |

La respuesta conserva `schema_version`, `horizon_minutes` y `seed`. `replications[]` incluye la semilla de cada réplica, `admitted`, `completed`, `pending`, `throughput_per_hour`, `mean_wait_minutes`, `mean_time_in_system_minutes` y `stations[]`. Cada estación informa `id`, `name`, `utilization`, `mean_queue_length` y `max_queue_length`. La utilización es una fracción entre 0 y 1.

`summary` devuelve `completed_mean`, `pending_mean`, `throughput_mean_per_hour`, `throughput_sd_per_hour`, `mean_wait_minutes` y `mean_time_in_system_minutes`. Los campos temporales pueden ser `null` si no hubo salidas. La desviación estándar muestral es `null` con una sola réplica. El cliente debe distinguir ausencia de dato y cero.

Los errores de validación usan HTTP 422. El cuerpo de la petición tiene un límite de 64 KiB y devuelve 413 si lo supera. El cliente muestra un aviso y conserva los parámetros editables. La API no requiere base de datos ni credenciales para este incremento.
