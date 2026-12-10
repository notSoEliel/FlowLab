import { describe, expect, it } from 'vitest'
import { evaluateOperationalTargets } from './operationalGoals'
import type { SimulationResult } from './simulation'

function result(samples: [completed: number, wait: number | null][]): SimulationResult {
  return {
    schema_version: 1, horizon_minutes: 30, seed: 42,
    summary: {
      completed_mean: 0, pending_mean: 0, throughput_mean_per_hour: 0, throughput_sd_per_hour: null,
      mean_wait_minutes: null, mean_time_in_system_minutes: null,
    },
    replications: samples.map(([completed, wait], seed) => ({
      seed, admitted: completed, completed, pending: 0, throughput_per_hour: 2 * completed,
      mean_wait_minutes: wait, mean_time_in_system_minutes: null, stations: [],
    })),
  }
}

describe('objetivos operativos', () => {
  it('incluye los límites y mantiene el fallo conocido cuando la espera está indefinida', () => {
    const outcome = result([[2, 5], [3, 6], [0, null]])
    expect(evaluateOperationalTargets(outcome, { maxWait: 5, minCompleted: 2 }, false)).toEqual({
      met: 1, missed: 2, unknown: 0, proportion: 1 / 3, interval: null,
    })
    expect(evaluateOperationalTargets(outcome, { maxWait: 5, minCompleted: null }, false)).toMatchObject({
      met: 1, missed: 1, unknown: 1, proportion: 0.5,
    })
    expect(evaluateOperationalTargets(result([[0, null]]), { maxWait: 0, minCompleted: 0 }, false)).toMatchObject({
      met: 0, missed: 0, unknown: 1, proportion: null,
    })
  })

  it('utiliza Wilson solo con suficientes réplicas estocásticas evaluables', () => {
    const samples: [number, number][] = Array.from({ length: 10 }, (_, index) => [2, index])
    const targets = { maxWait: 4, minCompleted: 1 }
    const { interval } = evaluateOperationalTargets(result(samples), targets, true)
    expect(interval?.lower).toBeCloseTo(0.237, 3)
    expect(interval?.upper).toBeCloseTo(0.763, 3)
    expect(evaluateOperationalTargets(result(samples.slice(1)), targets, true).interval).toBeNull()
    expect(evaluateOperationalTargets(result(samples), targets, false).interval).toBeNull()
  })
})
