import { describe, expect, it } from 'vitest'
import { fromSimulationRequest, validateModelDraft } from './simulation'
import { processExample, sectors } from './processExamples'

describe('Transferencia de experimentos al editor', () => {
  it.each(sectors)('conserva estaciones y cambia solo la capacidad de $name', (sector) => {
    for (let interval = 2; interval <= 10; interval++) {
      const base = processExample(sector, interval, 1)
      for (const capacity of [1, 2, 3]) {
        const { config, name, stationId } = processExample(sector, interval, capacity)
        expect(config.stations[1]).toMatchObject({ id: stationId, capacity, name: sector.stations[1] })
        expect(config.arrivals.interval).toEqual(
          sector.name === 'Servicios'
            ? { kind: 'exponential', mean_minutes: interval }
            : { kind: 'constant', minutes: interval },
        )
        expect(validateModelDraft(fromSimulationRequest(name, config)).request).toEqual(config)
        config.stations[1]!.capacity = 1
        expect(config).toEqual(base.config)
      }
    }
  })
})
