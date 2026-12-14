# FlowLab

Simulador web de procesos operativos para Tópicos Especiales II. Eliel García · 1GS242 · Universidad Tecnológica de Panamá.

El simulador permite editar una cadena de estaciones, configurar llegadas y recursos, y consultar indicadores calculados por SimPy. Con una cuenta local puedes guardar proyectos, escenarios y ejecuciones.

[Guía de evaluación](docs/ACADEMIC_DELIVERY.md) · [Requisitos e issues](docs/BACKLOG.md) · [Registro de IA](docs/AI_DEVELOPMENT_LOG.md) · [Pruebas en GitHub Actions](https://github.com/notSoEliel/FlowLab/actions/workflows/checks.yml)

Con Docker activo, ejecuta `bash scripts/dev-up.sh` en la raíz y abre [FlowLab](http://127.0.0.1:4173). La primera ejecución prepara los contenedores y la base de datos. El laboratorio público funciona sin cuenta ni proveedor de IA.

## Sustentación ampliada

Abre [el recorrido ampliado](http://127.0.0.1:4173/?sustentar=1) en pantalla completa desde la versión actual de `main`. La etiqueta académica v1.0.0 conserva la demo corta previa. La portada reproduce la animación al volver desde PowerPoint, salvo con movimiento reducido.

1. Pulsa **Ver propuesta de IA**. El texto y los parámetros proceden de una [respuesta almacenada](frontend/src/clinicDraft.json) del servicio de borradores con Qwen3 y MCP. El modelo local puede estar apagado.
2. Selecciona **Revisar en el editor** y cambia Consulta de 1 a 2. El editor de la exposición limita los cambios a esa variable y deja intactos los proyectos.
3. Pulsa **Simular y comparar**. La ruta pública calcula dos ejecuciones de SimPy. La aplicación comprueba ambas configuraciones antes de mostrar la cola.
4. Pulsa **Ver cola máxima**, **Ver cambio**, selecciona una predicción si hubo votación y pulsa **Ver resultado**. Escape sale del modo de presentación.

Si el tiempo es corto, entra directamente en [la cola del minuto 10](http://127.0.0.1:4173/demo?presentar=cola). Ambos recorridos necesitan la API local para simular.

## Primer experimento sin cuenta

En [FlowLab local](http://127.0.0.1:4173/#laboratorio), abre **Manufactura**. Con llegadas cada cuatro minutos se completan 10, 15 y 15 piezas en dos horas. Selecciona tres puestos y después **Control**. Pulsa **Ver evolución** para comparar la cola con uno y tres puestos en Ensamble. El máximo en Control sube de 0 a 12 piezas aunque el tercer puesto ya no eleva la producción.

![Manufactura con dos puestos en Ensamble y 15 piezas terminadas de 30 admitidas.](docs/figuras/manufactura.png)

En **Logística** cambia la demanda. En **Servicios** alterna llegadas y atención aleatorias. En **Administración** contrasta expedientes en cola y en proceso. **Salud** conserva la clínica de la sustentación. Abre **Ajustes y meta** para cambiar duración, horizonte y objetivo. **Editar este modelo** copia la configuración y selecciona la estación activa. La meta del laboratorio solo guía la comparación.

Consulta [las cinco configuraciones y su validación](docs/evidence/LAB_SIMPY.md). Para reproducir exactamente el documento académico, utiliza la etiqueta [v1.0.0](https://github.com/notSoEliel/FlowLab/tree/v1.0.0).


## Recorrido de prueba de la clínica

1. En la portada puedes elegir una capacidad y ejecutar el caso ficticio de atención ambulatoria sin cuenta. **Probar el simulador** lleva la selección y el resultado disponible a la demo.
2. Ejecuta con **1 recurso**. Abre **Ver la cola** y mueve el cursor al minuto 10 para ver cuándo aparece la primera persona en espera. También puedes reproducir y pausar el recorrido o consultar la tabla de cambios. Las mediciones provienen de la misma ejecución de SimPy.
3. Selecciona **Simular con 2 recursos** y abre **Ver comparación**. La espera promedio de todo el recorrido entre las atenciones completadas pasa de 13 a 0 min y las completadas pasan de 14 a 18. Usa el cursor común o **Ir al inicio de la espera** para ver las dos colas al minuto 10.
4. Usa **Abrir esta configuración en el editor** para trabajar en una copia del caso seleccionado. Puedes editar la cadena, los tiempos de servicio y las llegadas. **Resultados** abre la última simulación de la sesión.
5. Inicia sesión y abre **Proyectos** para guardar escenarios. Usa **Ejecutar y guardar** para registrar la versión simulada. **Ejecuciones** recupera el historial. **Comparar** muestra los parámetros que cambiaron y la diferencia de los indicadores a partir de las versiones de las dos ejecuciones elegidas.

## Retomar y preparar una alternativa

En **Proyectos**, pulsa **Continuar** para abrir el último escenario del proyecto en este navegador. Al volver a un escenario con una edición local, usa **Retomar borrador** o **Descartar borrador**. Si la revisión guardada cambió, puedes recuperar tu edición y guardarla como alternativa. Si el navegador bloquea el almacenamiento, avisa al editar y permite seguir simulando y guardando como de costumbre.

Para probar varias capacidades sobre una misma versión guardada, abre **Probar un rango de capacidades** debajo del editor. Elige una estación y un intervalo de dos a cinco capacidades que incluya la capacidad guardada. En el barrido o al elegir dos ejecuciones en **Comparar**, usa **Objetivos por réplica** para evaluar una espera máxima, un mínimo de completadas o ambas condiciones.

En el editor, **Buscar acciones** o `Alt+K` permite encontrar una estación por nombre y encuadrar el proceso. **Probar un cambio de capacidad** calcula dos resultados con la misma configuración y semillas. El experimento conserva la edición actual. Si tienes un proyecto abierto puedes guardar el ajuste probado como escenario alternativo.

En **Comparar**, después de ejecutar la comparación, abre **Guardar ficha de decisión** para registrar una conclusión y fijarla en el proyecto. La ficha recupera las dos ejecuciones históricas y se puede imprimir. En la demo pública, **Modo presentación** recorre la espera, el cambio de capacidad y su resultado, con pausa y lectura de datos en el mismo reloj.

Usa **Descargar modelo actual** para obtener un JSON con el modelo que ves en el editor, incluidas las ediciones validadas, las distribuciones y la semilla. Desde el editor o **Proyectos**, abre **Importar modelo**, elige un JSON de hasta 64 KiB y revisa los parámetros. Puedes corregir el nombre, los tiempos y el orden de estaciones antes de elegir el proyecto de destino y pulsar **Guardar como escenario nuevo**. Puedes empezar la revisión sin sesión y continuarla después de iniciar sesión. El CSV se descarga desde Resultados.

- **Duplicar**, en **Escenarios del proyecto**, copia la configuración guardada del escenario elegido y crea otro escenario con nombre propio.
- **Guardar como alternativa**, en el editor, usa la configuración que estás editando. Puedes ejecutar ambas versiones y compararlas sin alterar la configuración ni el historial del escenario base.

## Inspeccionar una ejecución guardada

En **Proyectos → Ejecuciones**, abre **Ver resultado**. En **Inspección por estación**, elige la estación y la réplica. **Ver cronología** reconstruye la cola con la configuración y la semilla de esa ejecución. Mueve el cursor o abre la tabla para consultar el minuto exacto de un cambio. **Descargar CSV** guarda las métricas de todas las réplicas y estaciones. Para probar con datos ficticios, guarda la configuración de la clínica con un recurso en Consulta y ejecútala. En el minuto 10 aparece una entidad en espera.

## Ejecutar con Docker

```sh
bash scripts/dev-up.sh
```

Abre [FlowLab local](http://127.0.0.1:4173). El script prepara una contraseña aleatoria en `.env` la primera vez, arranca PostgreSQL y ejecuta las migraciones. El volumen de PostgreSQL conserva los proyectos al detener y volver a iniciar los servicios. Usa `FLOWLAB_PORT=4180 bash scripts/dev-up.sh` para cambiar el puerto o `docker compose down` para detenerlos.

### Asistente opcional

Para usar la generación y la explicación en Docker Desktop, instala Ollama y descarga el modelo con `ollama pull qwen3:4b-instruct`. Arranca una instancia local con funciones de nube desactivadas. El ejemplo usa un segundo puerto para evitar conflictos con Ollama Desktop.

```sh
OLLAMA_HOST=127.0.0.1:11435 OLLAMA_NO_CLOUD=1 ollama serve
```

En otra terminal, dentro del repositorio:

```sh
FLOWLAB_LLM_PROVIDER=ollama FLOWLAB_OLLAMA_URL=http://host.docker.internal:11435 bash scripts/dev-up.sh
```

Crea una cuenta y abre «Generar borrador con IA». Revisa y aplica la propuesta antes de guardar o simular. «Explicar ejecución con IA» aparece al ver una ejecución guardada. Con el asistente desactivado, el comando de inicio normal permite simular, guardar y comparar. En una API iniciada fuera de Docker usa `FLOWLAB_OLLAMA_URL=http://127.0.0.1:11435` y la configuración de PostgreSQL.

Se verificó Ollama 0.40.19 con `qwen3:4b-instruct`, digest `0edcdef34593eac1aa2be9c7d06c432dcf81945adca5eca2f27662c18f168ba0`. El [proveedor local](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features), el [contrato MCP y HTTP](docs/API_CONTRACTS.md) y la [evaluación del asistente](docs/evaluations/assistant/README.md) describen cómo reproducir las pruebas.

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

Abre [la portada](http://127.0.0.1:5173), [el editor](http://127.0.0.1:5173/modelo) o [OpenAPI](http://127.0.0.1:8000/docs). Este arranque admite simulación manual. Para habilitar cuentas e historial fuera de Compose, proporciona `FLOWLAB_DATABASE_URL` con el dialecto `postgresql+psycopg` y ejecuta `uv run --locked alembic upgrade head` antes de iniciar la API. Configura `FLOWLAB_COOKIE_SECURE=true` y el origen exacto con `FLOWLAB_PUBLIC_ORIGIN` cuando la aplicación se sirva bajo HTTPS.

## Verificación

```sh
(cd backend && uv run --locked ruff check . && uv run --locked ruff format --check . && uv run --locked pytest)
(cd frontend && npm ci && npm run lint && npm run test && npm run build)
npm ci
npx playwright install chromium
npm run test:e2e
```

Playwright inicia servidores independientes en puertos reservados para la prueba. Para cambios de interfaz, consulta [el registro de skills](docs/SKILLS_REGISTRY.md). Para extender el producto, revisa [el contrato](docs/API_CONTRACTS.md), [las métricas](docs/SIMULATION_SPEC.md) y [la hoja de ruta](docs/ROADMAP.md).

Para incluir las cuentas con una base PostgreSQL desechable ya migrada, define `FLOWLAB_DATABASE_URL` y `FLOWLAB_REQUIRE_PERSISTENCE=1`. Deja `FLOWLAB_E2E_BASE_URL` sin definir y ejecuta `for part in 1 2 3; do npm run test:e2e -- --shard="$part/3" || break; done`. Cada grupo arranca una API propia. Así las cuentas ficticias de otras pruebas no agotan el límite de 24 intentos por dirección en 60 segundos. El caso de Ollama se ejecuta por separado con el proveedor local activo y `FLOWLAB_REQUIRE_LLM=1`.

Para verificar WebKit contra la aplicación en Compose, ejecuta `npx playwright install webkit` y luego `FLOWLAB_BROWSER=webkit FLOWLAB_E2E_BASE_URL=http://127.0.0.1:4173 npm run test:e2e`.

Consulta el [estado del incremento](docs/PROGRESS.md), el [historial de cambios](CHANGELOG.md) y la [evidencia verificable](docs/evidence/README.md).
