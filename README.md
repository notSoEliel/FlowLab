# FlowLab

Simulador web de procesos operativos para Tópicos Especiales II. Eliel García · 1GS242 · Universidad Tecnológica de Panamá.

El simulador permite editar una cadena de estaciones, configurar llegadas y recursos, y consultar indicadores calculados por SimPy. Con una cuenta local puedes guardar proyectos y escenarios y recuperar el historial de simulaciones. Desde un proyecto con dos o más ejecuciones, selecciona «Comparar escenarios» para ver diferencias de rendimiento, tiempos y carga. Abre el ejemplo de la interfaz, ajusta la capacidad y vuelve a simular para observar cómo cambian la cola, la utilización y el throughput.

## Ejecutar con Docker

```sh
bash scripts/dev-up.sh
```

Abre [FlowLab local](http://127.0.0.1:4173). El script prepara una contraseña aleatoria en `.env` la primera vez, arranca PostgreSQL y ejecuta las migraciones. El volumen de PostgreSQL conserva los proyectos al detener y volver a iniciar los servicios. Usa `FLOWLAB_PORT=4180 bash scripts/dev-up.sh` para cambiar el puerto o `docker compose down` para detenerlos.

## Desarrollo local

Necesitas Python 3.12, uv y Node 24. Inicia cada servicio en una terminal.

```sh
cd backend
uv sync --locked
uv run --locked uvicorn flowlab.main:app --host 127.0.0.1 --port 8000
```

```sh
cd frontend
npm ci
npm run dev -- --host 127.0.0.1
```

Abre [el editor](http://127.0.0.1:5173) y, para explorar el contrato, [OpenAPI](http://127.0.0.1:8000/docs). Este arranque admite simulación manual. Para habilitar cuentas e historial fuera de Compose, proporciona `FLOWLAB_DATABASE_URL` con el dialecto `postgresql+psycopg` y ejecuta `uv run --locked alembic upgrade head` antes de iniciar la API. Configura `FLOWLAB_COOKIE_SECURE=true` y el origen exacto con `FLOWLAB_PUBLIC_ORIGIN` cuando la aplicación se sirva bajo HTTPS.

## Verificación

```sh
(cd backend && uv run --locked ruff check . && uv run --locked ruff format --check . && uv run --locked pytest)
(cd frontend && npm ci && npm run lint && npm run test && npm run build)
npm ci
npx playwright install chromium
npm run test:e2e
```

Playwright inicia servidores independientes en puertos reservados para la prueba. Para cambios de interfaz, consulta [el registro de skills](docs/SKILLS_REGISTRY.md). Para extender el producto, revisa [el contrato](docs/API_CONTRACTS.md), [las métricas](docs/SIMULATION_SPEC.md) y [la hoja de ruta](docs/ROADMAP.md).

Para verificar WebKit contra la aplicación en Compose, ejecuta `npx playwright install webkit` y luego `FLOWLAB_BROWSER=webkit FLOWLAB_E2E_BASE_URL=http://127.0.0.1:4173 npm run test:e2e`.

Consulta el [estado del incremento](docs/PROGRESS.md), el [historial de cambios](CHANGELOG.md) y la [evidencia verificable](docs/evidence/README.md).
