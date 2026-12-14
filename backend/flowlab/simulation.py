from collections.abc import Generator
from dataclasses import dataclass, field
from decimal import Decimal
from hashlib import sha256
from random import Random
from statistics import mean, stdev
from time import monotonic

import simpy

from flowlab.contracts import (
    SEED_COUNT,
    Constant,
    Distribution,
    QueuePoint,
    QueueTrace,
    ReplicationResult,
    SimulationConfig,
    SimulationResult,
    Station,
    StationResult,
    Summary,
)


class SimulationDeadlineExceeded(RuntimeError):
    pass


def check_deadline(deadline: float | None) -> None:
    if deadline is not None and monotonic() >= deadline:
        raise SimulationDeadlineExceeded


def sample_time(distribution: Distribution, rng: Random) -> Decimal:
    if isinstance(distribution, Constant):
        return Decimal(str(distribution.minutes))
    return Decimal(str(rng.expovariate(1.0 / distribution.mean_minutes)))


def stream(seed: int, name: str) -> Random:
    digest = sha256(f"{seed}:{name}".encode()).digest()
    return Random(int.from_bytes(digest))


def replication_seeds(seed: int, count: int) -> list[int]:
    alternatives = Random(seed).sample(range(SEED_COUNT - 1), count - 1)
    return [seed, *(value + (value >= seed) for value in alternatives)]


@dataclass
class StationMonitor:
    waiting: int = 0
    busy: int = 0
    last_change: Decimal = Decimal(0)
    queue_area: Decimal = Decimal(0)
    busy_area: Decimal = Decimal(0)
    max_queue: int = 0

    def observe_until(self, now: Decimal) -> None:
        elapsed = now - self.last_change
        self.queue_area += self.waiting * elapsed
        self.busy_area += self.busy * elapsed
        if elapsed > 0:
            self.max_queue = max(self.max_queue, self.waiting)
        self.last_change = now


@dataclass
class StationRuntime:
    config: Station
    resource: simpy.Resource
    rng: Random
    monitor: StationMonitor = field(default_factory=StationMonitor)

    def serve(self, env: simpy.Environment) -> Generator[simpy.Event, None, Decimal]:
        joined_at = env.now
        with self.resource.request() as ticket:
            must_wait = not ticket.triggered
            if must_wait:
                self.monitor.observe_until(env.now)
                self.monitor.waiting += 1
            yield ticket

            self.monitor.observe_until(env.now)
            if must_wait:
                self.monitor.waiting -= 1
            self.monitor.busy += 1
            wait = env.now - joined_at
            yield env.timeout(sample_time(self.config.service, self.rng))

            self.monitor.observe_until(env.now)
            self.monitor.busy -= 1
        return wait

    def result(self, horizon: Decimal) -> StationResult:
        self.monitor.observe_until(horizon)
        utilization = self.monitor.busy_area / (self.config.capacity * horizon)
        if utilization > 1:
            raise RuntimeError("La ocupación medida supera la capacidad de la estación.")
        return StationResult(
            id=self.config.id,
            name=self.config.name,
            utilization=float(utilization),
            mean_queue_length=float(self.monitor.queue_area / horizon),
            max_queue_length=self.monitor.max_queue,
        )


@dataclass
class EntityTotals:
    admitted: int = 0
    completed: int = 0
    wait_minutes: Decimal = Decimal(0)
    system_minutes: Decimal = Decimal(0)

    def record_completion(self, wait: Decimal, in_system: Decimal) -> None:
        self.completed += 1
        self.wait_minutes += wait
        self.system_minutes += in_system


@dataclass
class ClosingState:
    waiting: int = 0
    in_service: int = 0


def run_replication(
    config: SimulationConfig,
    seed: int,
    *,
    queue: QueueTrace | None = None,
    closing: ClosingState | None = None,
    deadline: float | None = None,
) -> ReplicationResult:
    check_deadline(deadline)
    env = simpy.Environment(initial_time=Decimal(0))
    arrivals_rng = stream(seed, "arrivals")
    stations = [
        StationRuntime(
            station, simpy.Resource(env, station.capacity), stream(seed, f"service:{station.id}")
        )
        for station in config.stations
    ]
    totals = EntityTotals()

    def visit_stations() -> Generator[simpy.Event, None, None]:
        admitted_at = env.now
        total_wait = Decimal(0)
        for station in stations:
            total_wait += yield from station.serve(env)
        totals.record_completion(total_wait, env.now - admitted_at)

    def admit_entities() -> Generator[simpy.Event, None, None]:
        if config.arrivals.interval is None:
            return
        for index in range(config.arrivals.limit):
            if index:
                yield env.timeout(sample_time(config.arrivals.interval, arrivals_rng))
            totals.admitted += 1
            env.process(visit_stations())

    observed = None
    if queue is not None:
        observed = next(
            (station.monitor for station in stations if station.config.id == queue.station_id),
            None,
        )
        if observed is None:
            raise ValueError("La estación observada no existe en la simulación.")
        queue.points = [QueuePoint(minute=0, waiting=0)]

    env.process(admit_entities())
    horizon = Decimal(str(config.horizon_minutes))
    # SimPy coerces a numeric run(until=...) to binary float. Step through the
    # decimal event times to exclude events exactly on the observation boundary.
    events_until_check = 128
    while (event_minute := env.peek()) < horizon:
        env.step()
        if deadline is not None:
            events_until_check -= 1
            if events_until_check == 0:
                check_deadline(deadline)
                events_until_check = 128
        # Simultaneous callbacks can briefly add a waiter and start its service.
        # Record the state after all events at this time have been processed.
        if (
            queue is not None
            and observed is not None
            and observed.waiting != queue.points[-1].waiting
            and env.peek() != event_minute
        ):
            queue.points.append(QueuePoint(minute=float(event_minute), waiting=observed.waiting))
    check_deadline(deadline)
    if queue is not None:
        queue.points.append(
            QueuePoint(minute=config.horizon_minutes, waiting=queue.points[-1].waiting)
        )
    if closing is not None:
        # Observe the final stable state without processing events at the cutoff.
        closing.waiting = sum(station.monitor.waiting for station in stations)
        closing.in_service = sum(station.monitor.busy for station in stations)
    return ReplicationResult(
        seed=seed,
        admitted=totals.admitted,
        completed=totals.completed,
        pending=totals.admitted - totals.completed,
        throughput_per_hour=float(60 * totals.completed / horizon),
        mean_wait_minutes=(
            float(totals.wait_minutes / totals.completed) if totals.completed else None
        ),
        mean_time_in_system_minutes=(
            float(totals.system_minutes / totals.completed) if totals.completed else None
        ),
        stations=[station.result(horizon) for station in stations],
    )


def summarize(results: list[ReplicationResult]) -> Summary:
    throughputs = [result.throughput_per_hour for result in results]
    completed_total = sum(result.completed for result in results)
    total_wait = sum(
        result.mean_wait_minutes * result.completed
        for result in results
        if result.mean_wait_minutes is not None
    )
    total_system = sum(
        result.mean_time_in_system_minutes * result.completed
        for result in results
        if result.mean_time_in_system_minutes is not None
    )
    return Summary(
        completed_mean=mean(result.completed for result in results),
        pending_mean=mean(result.pending for result in results),
        throughput_mean_per_hour=mean(throughputs),
        throughput_sd_per_hour=stdev(throughputs) if len(throughputs) > 1 else None,
        mean_wait_minutes=total_wait / completed_total if completed_total else None,
        mean_time_in_system_minutes=total_system / completed_total if completed_total else None,
    )


def simulate(
    config: SimulationConfig,
    *,
    queue: QueueTrace | None = None,
    deadline: float | None = None,
) -> SimulationResult:
    if queue is not None and config.replications != 1:
        raise ValueError("La cronología requiere una sola réplica.")
    results = [
        run_replication(config, seed, queue=queue, deadline=deadline)
        for seed in replication_seeds(config.seed, config.replications)
    ]
    return SimulationResult(
        horizon_minutes=config.horizon_minutes,
        seed=config.seed,
        replications=results,
        summary=summarize(results),
    )
