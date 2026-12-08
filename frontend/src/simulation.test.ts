import { describe, expect, it } from 'vitest'
import { bottleneck, exampleModel, moveStation, stationMetrics, toSimulationRequest, validateModelDraft } from './simulation'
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

  it('reúne los errores simultáneos y conserva el texto y la prioridad del primer aviso', () => {
    const model = exampleModel()
    Object.assign(model, { name: ' ', horizon: '', seed: '4294967296', replications: '1.5' })
    model.arrivals = { enabled: true, limit: '-1', interval: { kind: 'exponential', time: '0' } }
    model.stations = model.stations.map((station) => {
      if (station.id === 'recepcion') {
        return { ...station, name: ' ', capacity: '0', service: { kind: 'constant', time: '0.0009' } }
      }
      return station.id === 'consulta' ? { ...station, capacity: '65' } : station
    })
    const original = structuredClone(model)
    const result = validateModelDraft(model)
    expect(result.request).toBeNull()
    expect(result.issues.map(({ field, stationId }) => [field, stationId])).toEqual([
      ['name', undefined],
      ['horizon', undefined],
      ['seed', undefined],
      ['replications', undefined],
      ['arrivalInterval', undefined],
      ['arrivalLimit', undefined],
      ['stationName', 'recepcion'],
      ['stationCapacity', 'recepcion'],
      ['stationService', 'recepcion'],
      ['stationCapacity', 'consulta'],
    ])
    expect(result.issues[6]?.message).toBe('Escribe un nombre de hasta 80 caracteres para la estación 1.')
    expect(result.issues[7]?.message).toContain('La capacidad de la estación 1')
    expect(result.issues[9]?.message).toContain('La capacidad de Consulta')
    expect(() => toSimulationRequest(model)).toThrow('Escribe un nombre para el proceso.')
    expect(model).toEqual(original)
  })

  it('convierte ambas distribuciones y conserva los valores inactivos de llegadas en el borrador', () => {
    const model = exampleModel()
    model.arrivals.interval = { kind: 'exponential', time: '2.5' }
    const result = validateModelDraft(model)
    expect(result.issues).toEqual([])
    expect(result.request?.arrivals).toEqual({ interval: { kind: 'exponential', mean_minutes: 2.5 }, limit: 40 })
    expect(result.request?.stations[0]?.service).toEqual({ kind: 'constant', minutes: 4 })
    expect(result.request).toEqual(toSimulationRequest(model))

    model.arrivals = { enabled: false, interval: { kind: 'exponential', time: '' }, limit: 'sin completar' }
    const disabled = validateModelDraft(model)
    expect(disabled.issues).toEqual([])
    expect(disabled.request?.arrivals).toEqual({ interval: null, limit: 0 })
    expect(model.arrivals.interval.time).toBe('')
    expect(model.arrivals.limit).toBe('sin completar')
  })

  it('valida el máximo de visitas con datos numéricos válidos y mantiene el error global de estaciones', () => {
    const model = exampleModel()
    model.stations.push({ id: 'revision', name: 'Revisión', capacity: '1', service: { kind: 'constant', time: '2' } })
    model.arrivals.limit = '5000'
    model.replications = '5'
    expect(validateModelDraft(model).issues).toEqual([])

    model.replications = '6'
    model.horizon = ''
    expect(validateModelDraft(model).issues.map(({ field }) => field)).toEqual(['horizon', 'visits'])
    expect(() => toSimulationRequest(model)).toThrow('El horizonte')

    model.replications = '9999'
    expect(validateModelDraft(model).issues.map(({ field }) => field)).toEqual(['horizon', 'replications'])
    model.stations = []
    expect(validateModelDraft(model).issues).toContainEqual({ field: 'stations', message: 'El modelo debe tener entre 1 y 12 estaciones.' })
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
