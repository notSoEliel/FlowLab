import type { SimulationRequest, SimulationResult } from './simulation'

export type ClinicCapacity = 1 | 2

export type QueuePoint = {
  minute: number
  waiting: number
}

export type ClinicDemo = {
  config: SimulationRequest
  result: SimulationResult
  queue: { station_id: string; points: QueuePoint[] }
}

export type ProcessExample = { name: string; config: SimulationRequest; stationId: string }

export const clinicCapacities = [1, 2] as const
export const clinicStation = 'consulta'
export const logisticsStation = 'log-empaque'

export function clinicCapacityAt(search: string): ClinicCapacity {
  const values = new URLSearchParams(search).getAll('capacidad')
  return values.length === 1 && values[0] === '2' ? 2 : 1
}

export function clinicPath(path: '/' | '/demo', capacity: ClinicCapacity, hash = '') {
  return `${path}${capacity === 2 ? '?capacidad=2' : ''}${hash}`
}

export const presentationMoments = ['cola', 'cambio', 'resultado'] as const
export type PresentationMoment = typeof presentationMoments[number]

export function presentationPath(moment: PresentationMoment, capacity: ClinicCapacity = 1) {
  const query = new URLSearchParams({ presentar: moment })
  if (capacity === 2) query.set('capacidad', '2')
  return `/demo?${query}`
}

export function presentationMomentAt(search: string): PresentationMoment | undefined {
  const value = new URLSearchParams(search).get('presentar')
  return presentationMoments.find((moment) => moment === value)
}

export function capacityLabel(capacity: ClinicCapacity) {
  return capacity === 1 ? '1 recurso' : '2 recursos'
}

async function runDemo(path: string, stationId: string, signal: AbortSignal, body?: string): Promise<ClinicDemo> {
  const response = await fetch(path, {
    method: 'POST',
    credentials: 'omit',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body,
    signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
  })
  if (!response.ok) throw new Error('El motor no pudo completar la demostración.')

  const demo: ClinicDemo = await response.json()
  const horizon = demo?.config?.horizon_minutes
  const points = demo?.queue?.points
  const station = demo?.config?.stations?.find(({ id }) => id === stationId)
  if (demo?.queue?.station_id !== stationId || !Number.isFinite(horizon) || horizon <= 0 ||
      !station || !demo.result?.summary || demo.result.horizon_minutes !== horizon ||
      !Array.isArray(points) || points.length < 2 || points[0]?.minute !== 0 || points.at(-1)?.minute !== horizon ||
      points.some((point, index) => !Number.isFinite(point?.minute) ||
        !Number.isInteger(point?.waiting) || point.waiting < 0 || (index > 0 && point.minute <= (points[index - 1]?.minute ?? 0)))) {
    throw new Error('El motor devolvió una traza incompatible con la demostración.')
  }
  return demo
}

export async function runClinicDemo(capacity: ClinicCapacity, signal: AbortSignal) {
  const demo = await runDemo('/api/demos/clinica', clinicStation, signal, JSON.stringify({ capacity }))
  if (demo.config.stations.find(({ id }) => id === clinicStation)?.capacity !== capacity) {
    throw new Error('El motor devolvió una capacidad incompatible con la demostración.')
  }
  return demo
}

export function runLogisticsDemo(signal: AbortSignal) {
  return runDemo('/api/demos/logistica', logisticsStation, signal)
}
