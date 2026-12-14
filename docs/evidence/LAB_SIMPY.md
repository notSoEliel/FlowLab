# Laboratorio · selección de escenarios con SimPy

Exploración del 14 de diciembre de 2026. Desde la raíz del repositorio, ejecutar con las dependencias bloqueadas del backend.

```sh
cd backend
PYTHONPATH=. uv run --locked python ../scripts/explorar_laboratorio.py
```

El script llama a `flowlab.simulation.simulate` y emite 57 filas CSV. Reproduce 15 configuraciones originales y explora 42 combinaciones, incluida la clínica de control. Los 15 resultados originales coincidieron íntegramente con el JSON de referencia local del laboratorio. El archivo externo es innecesario para repetir el barrido.

## Diseño y lectura

- Tres estaciones en serie, identificadas de `etapa-1` a `etapa-3`. Capacidades de 2, **1 / 2 / 3** y 1. Cada terna de resultados sigue ese orden de capacidad central. Semilla inicial 42.
- Horizonte en minutos, sistema vacío antes de la primera llegada en el minuto cero. Se procesa el intervalo [0, H). Límite de llegadas de 40 en la base y en Salud, 500 en los otros experimentos. Ninguna de las configuraciones elegidas agota el límite.
- La espera media suma las esperas de las tres etapas y se calcula sobre las entidades completadas. La media del tiempo en el sistema también incluye el servicio. Con congestión, las entidades que siguen pendientes al cierre quedan fuera de ambas medias.
- El script comprueba conservación de entidades y utilización entre 0 y 1. En los casos deterministas reproduce las tres trazas, comprueba el área y el máximo contra el motor y suma las colas al cierre. Pendientes menos quienes esperan da el total en servicio. El pico puede ocurrir antes del cierre.
- En los casos aleatorios, verifica semillas distintas por réplica y resultados idénticos al repetir el experimento. Las columnas de cierre quedan vacías si hay varias réplicas. Los picos son máximos observados entre todas las réplicas. Ver [especificación](../SIMULATION_SPEC.md).

## Línea base y selección

La base compartía llegadas cada 6 minutos, un horizonte de 120 minutos y tiempos fijos. Con dos y tres recursos, los cinco casos terminaban exactamente 18 entidades. Para evaluar el efecto de la capacidad, se compara **dentro de cada configuración**, pues también varían demanda, tiempos y horizonte entre la base y los nuevos casos.

| Sector | Tiempos originales | Salidas originales | Tiempos elegidos | Intervalo | H | Salidas elegidas | Espera media (min) |
|---|---|---|---|---:|---:|---|---|
| Manufactura | 3/9/5 | 12 / 18 / 18 | 3/10/7 | 4 | 120 | 10 / 15 / 15 | 27 / 21 / 21 |
| Logística | 4/10/3 | 11 / 18 / 18 | 2/10/2 | 3 | 120 | 11 / 22 / 32 | 35 / 20 / 4,84 |
| Servicios | 2/7/3 | 16 / 18 / 18 | 1/5/1 | 6 | 180 | 27,79 / 30,79 / 30,92 | 12,76 / 1,47 / 0,34 |
| Administración | 3/12/2 | 9 / 18 / 18 | 2/14/2 | 5 | 480 | 33 / 66 / 93 | 144 / 64 / 0 |
| Salud | 4/8/3 | 14 / 18 / 18 | 4/8/3 | 6 | 120 | 14 / 18 / 18 | 13 / 0 / 0 |

### Manufactura · ¿dónde se acumula el trabajo?

Con control final de 5, 7 y 9 minutos, agregar la segunda máquina aumentó la producción en 10, 5 y 1 unidades respectivamente. Se eligieron 7 minutos para que se vean tanto la ganancia inicial como el desplazamiento de la cola. Llegan 15 unidades/h. La capacidad nominal central sube de 6 a 12 y 18 unidades/h, mientras control procesa como máximo unas 8,57 por hora en régimen continuo.

Los picos de cola central bajan de 18 a 6 y 0. Los de control suben de 0 a 7 y 12. Al cierre esperan 18 / 6 / 0 en la etapa central y 0 / 6 / 11 en control. Con dos máquinas se alcanzan 15 salidas. La tercera despeja la cola central sin aumentar las salidas.

### Logística · ¿cuántos puestos permiten completar 25 pedidos?

Con intervalos de 6, 3 y 2 minutos entran 20, 40 y 60 pedidos y se completan 18, 32 y 33 con tres puestos. El intervalo de 3 permite alcanzar la meta con tres puestos y deja 8 pendientes, frente a 27 en el pico extremo. Pasar de dos a tres puestos produce 10 salidas adicionales (+45,45 %). Con solo 20 entradas la meta es inalcanzable incluso sin espera.

### Servicios · ¿qué cambia cuando varían los tiempos?

Llegadas cada 6 minutos y servicio central de 5 minutos, como constantes o como medias exponenciales. Registro y pago duran un minuto cada uno. Con un puesto la demanda nominal es 10/h y la capacidad central 12/h. Las llegadas cercanas y los servicios largos pueden producir filas aun con esa holgura.

| Llegadas | Atención | Réplicas | Espera media con un puesto (min) |
|---|---|---:|---:|
| Regulares | Fija | 1 | 0 |
| Regulares | Exponencial | 24 | 6,95 |
| Exponenciales | Fija | 24 | 7,62 |
| Exponenciales | Exponencial | 24 | 12,76 |

Se eligió la última combinación para iniciar con ambas fuentes de variabilidad y permitir aislarlas una a una. En esta muestra entraron en promedio 32,04 entidades con llegadas aleatorias y 30 con regulares. Mantener iguales las medias teóricas permite que fluctúe la cantidad observada. La espera de la tabla pondera por completadas. Para evaluar la meta, cada réplica cuenta una vez.

| Puestos | Media de salidas/h | Desviación muestral de salidas/h | Réplicas con espera media ≤ 5 min | IC de Wilson del 95 % para la proporción |
|---:|---:|---:|---:|---:|
| 1 | 9,26 | 1,40 | 5/24 | 9,2–40,5 % |
| 2 | 10,26 | 1,62 | 23/24 | 79,8–99,3 % |
| 3 | 10,31 | 1,64 | 24/24 | 86,2–100 % |

Dos puestos son la menor capacidad ensayada que cumple la meta en al menos el 90 % de estas réplicas. Los intervalos incluyen probabilidades menores del 90 % incluso con tres puestos. La evidencia describe turnos de tres horas desde vacío y sirve para exploración. Se necesitarían más réplicas independientes de confirmación para sostener una garantía de servicio.

### Administración · ¿queda cola al final de la jornada?

En 480 minutos ingresan 96 solicitudes desde vacío. Con revisión de 9 minutos, dos funcionarios ya eliminan la cola. Con 17 minutos aún esperan 11 expedientes con tres funcionarios. Se eligieron 14 minutos para mostrar cómo cambia la acumulación durante la jornada.

| Funcionarios | Esperando al cierre | En servicio al cierre | Pendientes | Completadas |
|---:|---:|---:|---:|---:|
| 1 | 61 | 2 | 63 | 33 |
| 2 | 27 | 3 | 30 | 66 |
| 3 | 0 | 3 | 3 | 93 |

El tercer funcionario permite completar 27 solicitudes adicionales (+40,91 %) y eliminar la espera al cierre. Quedan tres expedientes en procesamiento entre las estaciones.

### Salud · ¿aporta algo el tercer consultorio?

Se mantienen los parámetros originales de la sustentación. Entran 20 personas. Quedan 6 / 2 / 2 pendientes y el tiempo medio en el sistema es 28 / 15 / 15 minutos. Con dos consultorios desaparece la espera. Las dos últimas llegadas (minutos 108 y 114) necesitan al menos 15 minutos para completar el recorrido. Un tercer consultorio no cambia ninguno de estos resultados.

Estas comparaciones se limitan a las capacidades probadas y a sus horizontes. No se han modelado costos.
