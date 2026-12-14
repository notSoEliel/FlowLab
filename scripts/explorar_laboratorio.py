"""Reproduce la línea base y el barrido del laboratorio con el motor de FlowLab.

Desde backend: PYTHONPATH=. uv run --locked python ../scripts/explorar_laboratorio.py
La salida CSV va a stdout. No se abre una sesión ni se escribe en la base de datos.
"""

import csv
import sys
from itertools import product
from math import isclose
from statistics import mean

from scipy.stats import binomtest

from flowlab.contracts import Constant, Exponential, QueueTrace, SimulationConfig
from flowlab.simulation import simulate

BASE = {
    "Manufactura": (3, 9, 5),
    "Logística": (4, 10, 3),
    "Servicios": (2, 7, 3),
    "Administración": (3, 12, 2),
    "Salud": (4, 8, 3),
}


def candidates():
    for industry, times in BASE.items():
        yield "base", industry, times, 6, 120, False, False
    for control in (5, 7, 9):
        yield "barrido", "Manufactura", (3, 10, control), 4, 120, False, False
    for interval in (6, 3, 2):
        yield "barrido", "Logística", (2, 10, 2), interval, 120, False, False
    for arrivals, service in product((False, True), repeat=2):
        yield "barrido", "Servicios", (1, 5, 1), 6, 180, arrivals, service
    for review in (9, 14, 17):
        yield "barrido", "Administración", (2, review, 2), 5, 480, False, False
    yield "barrido", "Salud", BASE["Salud"], 6, 120, False, False


def distribution(minutes: int, stochastic: bool):
    return (
        Exponential(kind="exponential", mean_minutes=minutes)
        if stochastic
        else Constant(kind="constant", minutes=minutes)
    )


def closure(config, result):
    """Reconstruye el total en espera al cierre mediante tres trazas de la misma semilla."""
    if config.replications != 1:
        return None, None, None, None
    queues = []
    for index, station in enumerate(config.stations):
        trace = QueueTrace(station_id=station.id)
        repeated = simulate(config, queue=trace)
        assert repeated == result
        area = sum(
            a.waiting * (b.minute - a.minute)
            for a, b in zip(trace.points, trace.points[1:], strict=False)
        )
        observed = result.replications[0].stations[index]
        assert isclose(area / config.horizon_minutes, observed.mean_queue_length)
        assert max(point.waiting for point in trace.points) == observed.max_queue_length
        queues.append(trace.points[-1].waiting)
    waiting = sum(queues)
    in_service = result.replications[0].pending - waiting
    assert 0 <= in_service <= sum(s.capacity for s in config.stations)
    return waiting, in_service, queues[1], queues[2]


def main():
    writer = csv.writer(sys.stdout)
    writer.writerow(
        "serie sector tiempos intervalo horizonte llegada_exp servicio_central_exp puestos "
        "replicas admitidas completadas pendientes espera_min sistema_min salidas_h de_salidas_h "
        "pico_central pico_final esperando_cierre atendiendo_cierre "
        "cola_central_cierre cola_final_cierre "
        "replicas_espera_hasta_5 wilson_inferior wilson_superior".split()
    )
    for series, sector, times, interval, horizon, arrivals, service in candidates():
        for capacity in (1, 2, 3):
            config = SimulationConfig(
                schema_version=1,
                horizon_minutes=horizon,
                seed=42,
                replications=24 if arrivals or service else 1,
                arrivals={
                    "interval": distribution(interval, arrivals),
                    "limit": 40 if series == "base" or sector == "Salud" else 500,
                },
                stations=[
                    {
                        "id": f"etapa-{i + 1}",
                        "name": f"Etapa {i + 1}",
                        "capacity": count,
                        "service": distribution(t, i == 1 and service),
                    }
                    for i, (t, count) in enumerate(zip(times, (2, capacity, 1), strict=True))
                ],
            )
            result = simulate(config)
            runs, summary = result.replications, result.summary
            assert len({r.seed for r in runs}) == config.replications
            assert all(r.admitted == r.completed + r.pending for r in runs)
            assert all(0 <= s.utilization <= 1 for r in runs for s in r.stations)
            if config.replications > 1:
                assert result == simulate(config)
            waits = [r.mean_wait_minutes for r in runs if r.mean_wait_minutes is not None]
            met = sum(w <= 5 for w in waits)
            bounds = (
                binomtest(met, len(waits)).proportion_ci(method="wilson")
                if len(waits) >= 10
                else (None, None)
            )
            writer.writerow(
                [
                    series,
                    sector,
                    "/".join(map(str, times)),
                    interval,
                    horizon,
                    arrivals,
                    service,
                    capacity,
                    len(runs),
                    mean(r.admitted for r in runs),
                    summary.completed_mean,
                    summary.pending_mean,
                    summary.mean_wait_minutes,
                    summary.mean_time_in_system_minutes,
                    summary.throughput_mean_per_hour,
                    summary.throughput_sd_per_hour,
                    max(r.stations[1].max_queue_length for r in runs),
                    max(r.stations[2].max_queue_length for r in runs),
                    *closure(config, result),
                    met,
                    *bounds,
                ]
            )


if __name__ == "__main__":
    main()
