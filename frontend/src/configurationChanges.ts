import type { Distribution, SimulationRequest } from './simulation'

type Station = SimulationRequest['stations'][number]

type Change = {
  key: string
  label: string
  baseline: string
  alternative: string
}

const configurationNumber = new Intl.NumberFormat('es-PA', { maximumSignificantDigits: 17 })
const numberText = (value: number) => configurationNumber.format(value)
const capacityText = (value: number) => `${numberText(value)} ${value === 1 ? 'recurso' : 'recursos'}`
const minutesText = (value: number) => `${numberText(value)} min`

function distributionText(distribution: Distribution | null) {
  if (distribution === null) return 'Sin llegadas'
  return distribution.kind === 'constant'
    ? `Constante, ${minutesText(distribution.minutes)}`
    : `Exponencial, media de ${minutesText(distribution.mean_minutes)}`
}

function stationDetails(station: Station, index: number) {
  return `Posición ${index + 1}, ${capacityText(station.capacity)}. Servicio: ${distributionText(station.service)}`
}

function stationNames(stations: Station[]) {
  const byName = new Map<string, string>()
  const ambiguous = new Set<string>()
  for (const { name, id } of stations) {
    const previous = byName.get(name)
    if (previous && previous !== id) ambiguous.add(name)
    byName.set(name, id)
  }
  return (station: Station) => ambiguous.has(station.name) ? `${station.name} (${station.id})` : station.name
}

export function configurationChanges(baseline: SimulationRequest, alternative: SimulationRequest) {
  const changes: Change[] = []
  function record(key: string, label: string, previous: string, next: string) {
    if (previous !== next) changes.push({ key, label, baseline: previous, alternative: next })
  }

  record('horizon', 'Horizonte', minutesText(baseline.horizon_minutes), minutesText(alternative.horizon_minutes))
  record('replications', 'Réplicas', numberText(baseline.replications), numberText(alternative.replications))
  record('seed', 'Semilla inicial', numberText(baseline.seed), numberText(alternative.seed))
  record('arrivals', 'Intervalo de llegada', distributionText(baseline.arrivals.interval), distributionText(alternative.arrivals.interval))
  record('arrival-limit', 'Límite de llegadas', numberText(baseline.arrivals.limit), numberText(alternative.arrivals.limit))

  const label = stationNames([...baseline.stations, ...alternative.stations])
  const before = new Map(baseline.stations.map((station) => [station.id, station]))
  const after = new Map(alternative.stations.map((station) => [station.id, station]))
  const commonBefore = baseline.stations.filter(({ id }) => after.has(id))
  const commonAfter = alternative.stations.filter(({ id }) => before.has(id))
  if (commonBefore.some(({ id }, index) => id !== commonAfter[index]?.id)) {
    record('station-order', 'Orden de estaciones', baseline.stations.map(label).join(' → '), alternative.stations.map(label).join(' → '))
  }

  baseline.stations.forEach((station, index) => {
    const current = after.get(station.id)
    if (!current) {
      record(`removed-${station.id}`, `Estación retirada: ${label(station)}`, stationDetails(station, index), 'Ausente')
      return
    }
    record(`name-${station.id}`, `Nombre de ${label(station)}`, station.name, current.name)
    record(`capacity-${station.id}`, `Capacidad de ${label(station)}`, capacityText(station.capacity), capacityText(current.capacity))
    record(`service-${station.id}`, `Servicio de ${label(station)}`, distributionText(station.service), distributionText(current.service))
  })

  alternative.stations.forEach((station, index) => {
    if (!before.has(station.id)) {
      record(`added-${station.id}`, `Estación añadida: ${label(station)}`, 'Ausente', stationDetails(station, index))
    }
  })
  return changes
}
