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

export const clinicCapacities = [1, 2] as const
export const clinicStation = 'consulta'

export function clinicCapacityAt(search: string): ClinicCapacity {
  const values = new URLSearchParams(search).getAll('capacidad')
  return values.length === 1 && values[0] === '2' ? 2 : 1
}

export function clinicPath(path: '/' | '/demo', capacity: ClinicCapacity, hash = '') {
  return `${path}${capacity === 2 ? '?capacidad=2' : ''}${hash}`
}

export function capacityLabel(capacity: ClinicCapacity) {
  return capacity === 1 ? '1 recurso' : '2 recursos'
}

export async function runClinicDemo(capacity: ClinicCapacity, signal: AbortSignal): Promise<ClinicDemo> {
  const response = await fetch('/api/demos/clinica', {
    method: 'POST',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ capacity }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
  })
  if (!response.ok) throw new Error('El motor no pudo completar la demostración.')

  const demo: ClinicDemo = await response.json()
  const horizon = demo?.config?.horizon_minutes
  const points = demo?.queue?.points
  const consultation = demo?.config?.stations?.find(({ id }) => id === clinicStation)
  if (demo?.queue?.station_id !== clinicStation || !Number.isFinite(horizon) || horizon <= 0 ||
      consultation?.capacity !== capacity || !demo.result?.summary || demo.result.horizon_minutes !== horizon ||
      !Array.isArray(points) || points.length < 2 || points[0]?.minute !== 0 || points.at(-1)?.minute !== horizon ||
      points.some((point, index) => !Number.isFinite(point?.minute) ||
        !Number.isInteger(point?.waiting) || point.waiting < 0 || (index > 0 && point.minute <= (points[index - 1]?.minute ?? 0)))) {
    throw new Error('El motor devolvió una traza incompatible con la demostración.')
  }
  return demo
}
