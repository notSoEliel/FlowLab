import { describe, expect, it } from 'vitest'
import { configurationChanges } from './configurationChanges'
import { exampleModel, toSimulationRequest } from './simulation'
import type { SimulationRequest } from './simulation'

const clinic = () => toSimulationRequest(exampleModel())

describe('configurationChanges', () => {
  it('shows only the capacity that differs and leaves an identical pair empty', () => {
    const baseline = clinic()
    const alternative = clinic()
    alternative.stations.find(({ id }) => id === 'consulta')!.capacity = 2

    expect(configurationChanges(baseline, clinic())).toEqual([])
    expect(configurationChanges(baseline, alternative)).toEqual([
      { key: 'capacity-consulta', label: 'Capacidad de Consulta', baseline: '1 recurso', alternative: '2 recursos' },
    ])
  })

  it('distinguishes removed and added stations from a reorder of shared stations', () => {
    const baseline = clinic()
    const reception = baseline.stations.find(({ id }) => id === 'recepcion')!
    const consultation = baseline.stations.find(({ id }) => id === 'consulta')!
    const newStation = { ...reception, id: 'farmacia', name: 'Farmacia' }
    const alternative = { ...baseline, stations: [newStation, reception, consultation] }

    expect(configurationChanges(baseline, alternative).map(({ key }) => key)).toEqual(['removed-alta', 'added-farmacia'])
    const reordered = { ...alternative, stations: [newStation, consultation, reception] }
    expect(configurationChanges(baseline, reordered).map(({ key }) => key))
      .toEqual(['station-order', 'removed-alta', 'added-farmacia'])
  })

  it('includes changes in simulation parameters and service distributions', () => {
    const baseline = clinic()
    const alternative: SimulationRequest = {
      ...clinic(),
      horizon_minutes: 45,
      replications: 5,
      seed: 178,
      arrivals: { interval: null, limit: 0 },
    }
    const consultation = alternative.stations.find(({ id }) => id === 'consulta')!
    consultation.name = 'Consulta general'
    consultation.service = { kind: 'exponential', mean_minutes: 8.25 }

    expect(configurationChanges(baseline, alternative).map(({ key }) => key))
      .toEqual(['horizon', 'replications', 'seed', 'arrivals', 'arrival-limit', 'name-consulta', 'service-consulta'])
  })
})
