import { expect, it } from 'vitest'
import { createResultCsv } from './resultCsv'
import type { SimulationResult } from './simulation'

it('exporta métricas sin redondear, conserva ceros y protege el texto de fórmulas', () => {
  const result: SimulationResult = {
    schema_version: 1,
    horizon_minutes: 120,
    seed: 42,
    summary: {
      completed_mean: 0, pending_mean: 5, throughput_mean_per_hour: 0, throughput_sd_per_hour: null,
      mean_wait_minutes: null, mean_time_in_system_minutes: null,
    },
    replications: [{
      seed: 42, admitted: 5, completed: 0, pending: 5, throughput_per_hour: 0,
      mean_wait_minutes: null, mean_time_in_system_minutes: null,
      stations: [{
        id: 'consulta', name: ' =SUM("datos", 1)', utilization: 0.625,
        mean_queue_length: 2.3333333333333335, max_queue_length: 5,
      }],
    }],
  }

  expect(createResultCsv(result, 'run-1').split('\r\n')[1]).toBe(
    `"run-1",1,42,120,"consulta","' =SUM(""datos"", 1)",5,0,5,0,,,62.5,2.3333333333333335,5`,
  )
})
