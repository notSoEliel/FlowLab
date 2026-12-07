export const limits = {
  durationMin: 0.001,
  durationMax: 10080,
  arrivalLimit: 5000,
  stations: 12,
  capacity: 64,
  replications: 32,
  seed: 4294967295,
  visits: 100000,
} as const

type DistributionKind = 'constant' | 'exponential'

export type Distribution =
  | { kind: 'constant'; minutes: number }
  | { kind: 'exponential'; mean_minutes: number }

export type DraftDistribution = {
  kind: DistributionKind
  time: string
}

export type StationDraft = {
  id: string
  name: string
  capacity: string
  service: DraftDistribution
}

export type ModelDraft = {
  name: string
  horizon: string
  seed: string
  replications: string
  arrivals: { enabled: boolean; limit: string; interval: DraftDistribution }
  stations: StationDraft[]
}

export type SimulationRequest = {
  schema_version: 1
  horizon_minutes: number
  seed: number
  replications: number
  arrivals: { interval: Distribution | null; limit: number }
  stations: { id: string; name: string; capacity: number; service: Distribution }[]
}

export type StationResult = {
  id: string
  name: string
  utilization: number
  mean_queue_length: number
  max_queue_length: number
}

type Replication = {
  seed: number
  admitted: number
  completed: number
  pending: number
  throughput_per_hour: number
  mean_wait_minutes: number | null
  mean_time_in_system_minutes: number | null
  stations: StationResult[]
}

export type SimulationResult = {
  schema_version: 1
  horizon_minutes: number
  seed: number
  replications: Replication[]
  summary: {
    completed_mean: number
    pending_mean: number
    throughput_mean_per_hour: number
    throughput_sd_per_hour: number | null
    mean_wait_minutes: number | null
    mean_time_in_system_minutes: number | null
  }
}

export function exampleModel(): ModelDraft {
  return {
    name: 'Flujo de atención ambulatoria',
    horizon: '120',
    seed: '42',
    replications: '1',
    arrivals: { enabled: true, limit: '40', interval: { kind: 'constant', time: '6' } },
    stations: [
      { id: 'recepcion', name: 'Recepción', capacity: '2', service: { kind: 'constant', time: '4' } },
      { id: 'consulta', name: 'Consulta', capacity: '1', service: { kind: 'constant', time: '8' } },
      { id: 'alta', name: 'Alta', capacity: '1', service: { kind: 'constant', time: '3' } },
    ],
  }
}

const number = new Intl.NumberFormat('es-PA', { maximumFractionDigits: 3 })

const date = new Intl.DateTimeFormat('es-PA', {
  day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit',
})

export function formatRunDate(value: string): string {
  return date.format(new Date(value))
}

export function formatNumber(value: number | null) {
  return value === null ? '—' : number.format(value)
}

export function stationCount(count: number) {
  return `${count} ${count === 1 ? 'estación' : 'estaciones'}`
}

function parseNumber(text: string, name: string, min: number, max: number, integer = false) {
  const value = text.trim() === '' ? Number.NaN : Number(text)
  if (!Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
    throw new Error(`${name} debe estar entre ${formatNumber(min)} y ${formatNumber(max)}${integer ? ' y ser un entero' : ''}.`)
  }
  return value
}

function distribution(draft: DraftDistribution, label: string): Distribution {
  const minutes = parseNumber(draft.time, label, limits.durationMin, limits.durationMax)
  return draft.kind === 'constant' ? { kind: 'constant', minutes } : { kind: 'exponential', mean_minutes: minutes }
}

export function toSimulationRequest(draft: ModelDraft): SimulationRequest {
  if (!draft.name.trim()) throw new Error('Escribe un nombre para el proceso.')
  const horizon = parseNumber(draft.horizon, 'El horizonte', limits.durationMin, limits.durationMax)
  const seed = parseNumber(draft.seed, 'La semilla', 0, limits.seed, true)
  const replications = parseNumber(draft.replications, 'El número de réplicas', 1, limits.replications, true)

  const arrivals = draft.arrivals.enabled
    ? {
        interval: distribution(draft.arrivals.interval, 'El intervalo de llegada'),
        limit: parseNumber(draft.arrivals.limit, 'El límite de llegadas', 0, limits.arrivalLimit, true),
      }
    : { interval: null, limit: 0 }

  if (draft.stations.length < 1 || draft.stations.length > limits.stations) {
    throw new Error(`El modelo debe tener entre 1 y ${limits.stations} estaciones.`)
  }
  if (arrivals.limit * draft.stations.length * replications > limits.visits) {
    throw new Error('Reduce el límite de llegadas, las estaciones o las réplicas. El máximo es 100 000 visitas previstas.')
  }

  const stations = draft.stations.map((station, index) => {
    const name = station.name.trim()
    if (!name || name.length > 80) {
      throw new Error(`Escribe un nombre de hasta 80 caracteres para la estación ${index + 1}.`)
    }
    return {
      id: station.id,
      name,
      capacity: parseNumber(station.capacity, `La capacidad de ${name}`, 1, limits.capacity, true),
      service: distribution(station.service, `El tiempo de servicio de ${name}`),
    }
  })

  return { schema_version: 1, horizon_minutes: horizon, seed, replications, arrivals, stations }
}

export function moveStation(stations: StationDraft[], id: string, step: -1 | 1): StationDraft[] {
  const index = stations.findIndex((item) => item.id === id)
  const target = index + step
  const selected = stations[index]
  if (!selected || target < 0 || target >= stations.length) return stations

  const reordered = stations.slice()
  reordered.splice(index, 1)
  reordered.splice(target, 0, selected)
  return reordered
}

export function stationMetrics(result: SimulationResult): StationResult[] {
  const first = result.replications[0]
  if (!first) return []

  const byId = new Map<string, StationResult & { runs: number }>()
  for (const replication of result.replications) {
    for (const station of replication.stations) {
      const accumulated = byId.get(station.id)
      if (accumulated) {
        accumulated.utilization += station.utilization
        accumulated.mean_queue_length += station.mean_queue_length
        accumulated.max_queue_length = Math.max(accumulated.max_queue_length, station.max_queue_length)
        accumulated.runs += 1
      } else {
        byId.set(station.id, { ...station, runs: 1 })
      }
    }
  }
  return Array.from(byId.values(), ({ runs, utilization, mean_queue_length, ...station }) => ({
    ...station,
    utilization: utilization / runs,
    mean_queue_length: mean_queue_length / runs,
  }))
}

export function bottleneck(stations: StationResult[]): StationResult | undefined {
  return stations.reduce<StationResult | undefined>((current, station) => {
    if (station.mean_queue_length <= 0) return current
    if (!current || station.mean_queue_length > current.mean_queue_length) return station
    if (station.mean_queue_length === current.mean_queue_length && station.utilization > current.utilization) return station
    return current
  }, undefined)
}

export async function runSimulation(request: SimulationRequest, abortSignal?: AbortSignal): Promise<SimulationResult> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 20_000)
  const cancel = () => controller.abort(abortSignal?.reason)
  if (abortSignal?.aborted) cancel()
  else abortSignal?.addEventListener('abort', cancel, { once: true })
  try {
    let response: Response
    try {
      response = await fetch('/api/simulations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        signal: controller.signal,
      })
    } catch {
      throw new Error(controller.signal.aborted
        ? 'La simulación tardó demasiado. Reduce el horizonte o el número de réplicas y vuelve a intentar.'
        : 'El motor de simulación no está disponible. Comprueba la conexión e inténtalo de nuevo.')
    }
    if (!response.ok) {
      throw new Error(response.status === 422
        ? 'El motor rechazó la configuración. Revisa las estaciones y los parámetros de la simulación.'
        : 'El motor de simulación no respondió correctamente. Inténtalo de nuevo.')
    }
    const result: SimulationResult = await response.json()
    if (result.schema_version !== 1 || !result.summary || result.replications?.length !== request.replications) {
      throw new Error('El motor devolvió una respuesta incompatible con esta versión del editor.')
    }
    return result
  } finally {
    abortSignal?.removeEventListener('abort', cancel)
    clearTimeout(timeout)
  }
}

function draftDistribution(value: Distribution): DraftDistribution {
  return {
    kind: value.kind,
    time: String(value.kind === 'constant' ? value.minutes : value.mean_minutes),
  }
}

export function fromSimulationRequest(name: string, config: SimulationRequest): ModelDraft {
  const { arrivals } = config
  return {
    name,
    horizon: String(config.horizon_minutes),
    seed: String(config.seed),
    replications: String(config.replications),
    arrivals: {
      enabled: arrivals.interval !== null,
      interval: arrivals.interval ? draftDistribution(arrivals.interval) : { kind: 'constant', time: '6' },
      limit: String(arrivals.limit),
    },
    stations: config.stations.map((station) => ({
      id: station.id,
      name: station.name,
      capacity: String(station.capacity),
      service: draftDistribution(station.service),
    })),
  }
}

export function matchesSavedModel(draft: ModelDraft, name: string, config: SimulationRequest): boolean {
  if (draft.name.trim() !== name) return false
  try {
    return JSON.stringify(toSimulationRequest(draft)) ===
      JSON.stringify(toSimulationRequest(fromSimulationRequest(name, config)))
  } catch {
    return false
  }
}
