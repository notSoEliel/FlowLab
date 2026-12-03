import { describe, expect, it } from 'vitest'
import { bottleneck, exampleModel, moveStation, stationMetrics, toSimulationRequest } from './simulation'
import type { SimulationResult, StationResult } from './simulation'

describe('contrato de simulación en el editor', () => {
  it('convierte el ejemplo a una cadena con parámetros definidos', () => {
    const request = toSimulationRequest(exampleModel())
    expect(request).toMatchObject({
      schema_version: 1,
      horizon_minutes: 120,
      seed: 42,
      replications: 1,
      arrivals: { interval: { kind: 'constant', minutes: 6 }, limit: 40 },
    })
    expect(request.stations.map((station) => station.id)).toEqual(['recepcion', 'consulta', 'alta'])
  })

  it('envía la media exponencial y permite desactivar llegadas', () => {
    const model = exampleModel()
    model.arrivals.enabled = false
    const station = model.stations[0]
    if (!station) throw new Error('El ejemplo debe tener estaciones')
    station.service = { kind: 'exponential', time: '3.25' }
    const request = toSimulationRequest(model)
    expect(request.arrivals).toEqual({ interval: null, limit: 0 })
    expect(request.stations[0]?.service).toEqual({ kind: 'exponential', mean_minutes: 3.25 })
  })

  it('bloquea valores vacíos y capacidades fraccionarias', () => {
    const model = exampleModel()
    expect(() => toSimulationRequest({ ...model, horizon: '' })).toThrow('El horizonte')
    const stations = model.stations.map((station) => ({ ...station, capacity: '0.5' }))
    expect(() => toSimulationRequest({ ...model, stations })).toThrow('La capacidad de')
  })

  it('bloquea una solicitud por encima del presupuesto de visitas', () => {
    const model = exampleModel()
    expect(() => toSimulationRequest({
      ...model,
      replications: '32',
      arrivals: { ...model.arrivals, limit: '5000' },
    })).toThrow('100 000 visitas previstas')
  })

  it('ordena estaciones sin mutar el modelo previo', () => {
    const stations = exampleModel().stations
    const ordered = moveStation(stations, 'consulta', -1)
    expect(ordered.map((station) => station.id)).toEqual(['consulta', 'recepcion', 'alta'])
    expect(stations.map((station) => station.id)).toEqual(['recepcion', 'consulta', 'alta'])
    expect(moveStation(stations, 'recepcion', -1)).toBe(stations)
  })
})

function station(id: string, utilization: number, mean_queue_length: number, max_queue_length: number): StationResult {
  return { id, name: id, utilization, mean_queue_length, max_queue_length }
}

describe('indicadores por estación', () => {
  it('promedia utilización y cola media y conserva el mayor pico', () => {
    const base = {
      admitted: 4,
      completed: 3,
      pending: 1,
      throughput_per_hour: 3,
      mean_wait_minutes: 1,
      mean_time_in_system_minutes: 3,
    }
    const result: SimulationResult = {
      schema_version: 1,
      horizon_minutes: 60,
      seed: 1,
      replications: [
        { ...base, seed: 1, stations: [station('A', 0.25, 2, 5)] },
        { ...base, seed: 2, stations: [station('A', 0.75, 4, 4)] },
      ],
      summary: {
        completed_mean: 3,
        pending_mean: 1,
        throughput_mean_per_hour: 3,
        throughput_sd_per_hour: 0,
        mean_wait_minutes: 1,
        mean_time_in_system_minutes: 3,
      },
    }
    expect(stationMetrics(result)).toEqual([station('A', 0.5, 3, 5)])
  })

  it('desempata por utilización sin inventar un diagnóstico cuando no hay cola', () => {
    expect(bottleneck([station('A', 0.95, 0, 0)])).toBeUndefined()
    expect(bottleneck([station('A', 0.6, 3, 6), station('B', 0.9, 3, 4)])?.id).toBe('B')
  })
})
