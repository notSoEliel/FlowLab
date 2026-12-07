import type { SimulationResult } from './simulation'

type Cell = string | number | null

const columns = [
  'ejecucion_id', 'replica', 'semilla', 'horizonte_min', 'estacion_id', 'estacion',
  'admitidas', 'completadas', 'pendientes', 'rendimiento_ent_h', 'espera_min',
  'tiempo_sistema_min', 'utilizacion_pct', 'cola_media_ent', 'cola_maxima_ent',
]

function encodeCell(value: Cell) {
  if (value === null) return ''
  if (typeof value === 'number') return String(value)
  const safe = /^[\t\r\n]|^\s*[=+@-]/u.test(value) ? "'" + value : value
  return '"' + safe.replaceAll('"', '""') + '"'
}

export function createResultCsv(result: SimulationResult, runId = '') {
  const rows: Cell[][] = result.replications.flatMap((replica, index) => replica.stations.map((station) => [
    runId, index + 1, replica.seed, result.horizon_minutes, station.id, station.name,
    replica.admitted, replica.completed, replica.pending, replica.throughput_per_hour, replica.mean_wait_minutes,
    replica.mean_time_in_system_minutes, station.utilization * 100, station.mean_queue_length, station.max_queue_length,
  ]))
  return [columns.join(','), ...rows.map((row) => row.map(encodeCell).join(','))].join('\r\n') + '\r\n'
}

export function downloadResultCsv(result: SimulationResult, runId?: string) {
  const file = new Blob(['\uFEFF', createResultCsv(result, runId)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = `flowlab-${runId ?? `semilla-${result.seed}`}.csv`
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 5000)
}
