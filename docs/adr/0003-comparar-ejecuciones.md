# ADR 0003 · Comparación de ejecuciones conservadas

Estado: aceptado para el incremento 3.

La comparación se calcula a partir de las instantáneas ya guardadas. Dos ejecuciones pueden provenir de escenarios distintos o de versiones distintas del mismo escenario. La selección se limita a un proyecto privado y se pagina mediante el identificador de la última ejecución visible. No se agrega una tabla ni se ejecuta otra simulación para comparar.

La estimación de incertidumbre se concentra en el rendimiento. El motor conserva las semillas por réplica, por lo que el cálculo puede emparejar semillas iguales. Para grupos disjuntos se aplica Welch con sus grados de libertad fraccionarios. Se usa `scipy.special.stdtrit` para evaluar el cuantil de Student y se conserva la dependencia en el lockfile. Los casos sin condiciones adecuadas muestran el cambio observado y el motivo por el que no se estima intervalo.

Los tiempos medios de espera y permanencia mantienen el denominador de entidades completadas. Las estaciones se comparan por ID, mostrando ambos nombres cuando cambian. En procesos editados independientemente, corresponde revisar que ambas estaciones representen la misma actividad. [Semántica y referencias](../SIMULATION_SPEC.md#comparación-de-ejecuciones-guardadas)
