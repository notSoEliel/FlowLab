import type { SimulationRequest, SimulationResult } from './simulation'

export type OperationalTargets = { maxWait: number | null; minCompleted: number | null }

export function isStochastic(config: SimulationRequest) {
  return config.arrivals.interval !== null && (
    config.arrivals.interval.kind !== 'constant' || config.stations.some(({ service }) => service.kind !== 'constant')
  )
}

export function evaluateOperationalTargets(result: SimulationResult, targets: OperationalTargets, stochastic: boolean) {
  let met = 0
  let missed = 0
  let unknown = 0
  for (const replica of result.replications) {
    const wait = replica.mean_wait_minutes
    if ((targets.minCompleted !== null && replica.completed < targets.minCompleted) ||
        (targets.maxWait !== null && wait !== null && wait > targets.maxWait)) {
      missed++
    } else if (targets.maxWait !== null && wait === null) {
      unknown++
    } else {
      met++
    }
  }

  const count = met + missed
  const proportion = count > 0 ? met / count : null
  let interval: { lower: number; upper: number } | null = null
  if (stochastic && count >= 10 && proportion !== null) {
    const z = 1.959963984540054
    const denominator = 1 + z ** 2 / count
    const center = (proportion + z ** 2 / (2 * count)) / denominator
    const radius = z * Math.sqrt((proportion * (1 - proportion) + z ** 2 / (4 * count)) / count) / denominator
    interval = { lower: Math.max(0, center - radius), upper: Math.min(1, center + radius) }
  }
  return { met, missed, unknown, proportion, interval }
}
