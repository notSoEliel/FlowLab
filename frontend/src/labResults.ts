import { validQueuePoints } from './queueTimeline'
import type { QueuePoint } from './clinicDemo'
import { evaluateOperationalTargets } from './operationalGoals'
import { capacities, patterns, processExample } from './processExamples'
import type { Conditions, Sector } from './processExamples'
import { runSimulation, stationMetrics } from './simulation'
import type { SimulationRequest, SimulationResult } from './simulation'

const formatter = new Intl.NumberFormat('es-PA', { maximumFractionDigits: 2 })
export const fmt = (n: number | null) => (n === null ? '—' : formatter.format(n))
export const sign = (n: number) => (n > 0 ? '+' : '') + fmt(n)
export function difference(a: number, b: number) {
  return sign(b - a) + (a > 0 ? ' (' + sign((100 * (b - a)) / a) + ' %)' : '')
}

export function summarize(result: SimulationResult, config: SimulationRequest) {
  const rows = result.replications
  if (
    rows.length !== config.replications ||
    result.horizon_minutes !== config.horizon_minutes ||
    result.seed !== config.seed ||
    rows.some(
      (r) =>
        r.admitted !== r.completed + r.pending ||
        r.stations.length !== 3 ||
        r.stations.some((s, i) => s.id !== config.stations[i]?.id),
    )
  )
    throw new Error('Respuesta incompatible')
  const stats = result.summary
  return {
    result,
    config,
    stations: stationMetrics(result),
    completed: stats.completed_mean,
    pending: stats.pending_mean,
    admitted: rows.reduce((total, r) => total + r.admitted, 0) / rows.length,
    wait: stats.mean_wait_minutes,
    throughput: stats.throughput_mean_per_hour,
    sd: stats.throughput_sd_per_hour,
  }
}
export type Outcome = ReturnType<typeof summarize>

export async function compare(sector: Sector, settings: Conditions, signal: AbortSignal) {
  return Promise.all(
    capacities.map(async (c) => {
      const { config } = processExample(sector, settings.interval, c, settings)
      return summarize(await runSimulation(config, signal), config)
    }),
  )
}

export async function variability(
  sector: Sector,
  settings: Conditions,
  capacity: number,
  current: Outcome,
  signal: AbortSignal,
) {
  return Promise.all(
    patterns.map(async (pattern) => {
      if (pattern.randomArrivals === settings.randomArrivals && pattern.randomService === settings.randomService)
        return current
      const { config } = processExample(sector, settings.interval, capacity, { ...settings, ...pattern })
      return summarize(await runSimulation(config, signal), config)
    }),
  )
}

export type Closing = { waiting: number; in_service: number; points: QueuePoint[] }
export async function trace(run: Outcome, stage: number, signal: AbortSignal): Promise<Closing> {
  const res = await fetch('/api/laboratory/trace', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ config: run.config, station_id: run.config.stations[stage]!.id }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
  })
  if (!res.ok) throw new Error('No se pudo leer la cola')
  const closing: Closing = await res.json()
  if (
    closing.waiting + closing.in_service !== run.pending ||
    !validQueuePoints(closing.points, run.config.horizon_minutes)
  )
    throw new Error('Cierre incompatible')
  return closing
}

export function assess(runs: Outcome[], waitGoal: boolean, target: number) {
  const scores = runs.map(({ result }) => {
    const evaluation = evaluateOperationalTargets(
      result,
      waitGoal ? { maxWait: target, minCompleted: null } : { maxWait: null, minCompleted: target },
      result.replications.length > 1,
    )
    return { ...evaluation, passed: evaluation.met / result.replications.length >= 0.9 }
  })
  const index = scores.findIndex((s) => s.passed)
  return { scores, minimum: index < 0 ? null : index + 1 }
}
