import { useEffect, useId, useRef, useState } from 'react'
import { Activity, Clock3 } from 'lucide-react'
import { QueueReplay } from './ClinicReplay'
import { validQueuePoints } from './queueTimeline'
import { formatNumber } from './simulation'
import type { SimulationResult, StationResult } from './simulation'
import { workspaceApi, WorkspaceError } from './workspaceApi'
import type { RunLocation, RunQueue } from './workspaceApi'
import './result-inspector.css'

type TraceState =
  | { status: 'loading' }
  | { status: 'ready'; value: RunQueue }
  | { status: 'error'; message: string }

export const resultInspectorId = 'inspeccion-estacion'
export const resultInspectorHeadingId = 'inspeccion-estacion-titulo'
export type ResultSelection = { stationId: string; replication: number }

type StationIdentity = Pick<StationResult, 'id' | 'name'>

export function stationLabel(station: StationIdentity, stations: readonly StationIdentity[]) {
  if (!stations.some(({ id, name }) => id !== station.id && name === station.name)) return station.name
  const position = stations.findIndex(({ id }) => id === station.id)
  return `${station.name} (estación ${position + 1})`
}

export function ResultInspector({ result, selection, onSelect, savedRun }: {
  result: SimulationResult
  selection: ResultSelection
  onSelect: (selection: ResultSelection) => void
  savedRun?: RunLocation | null
}) {
  const id = useId()
  const { stationId, replication } = selection
  const [observation, setObservation] = useState<{ selection: ResultSelection; trace: TraceState } | null>(null)
  const request = useRef<{ selection: ResultSelection; controller: AbortController } | null>(null)
  const trace = observation?.selection === selection ? observation.trace : null
  const replica = result.replications[replication - 1]
  const station = replica?.stations.find(({ id }) => id === stationId)

  useEffect(() => () => {
    if (request.current?.selection !== selection) return
    request.current.controller.abort()
    request.current = null
  }, [selection])

  async function loadTrace() {
    if (!savedRun || !station || !replica || request.current?.selection === selection) return
    request.current?.controller.abort()
    const controller = new AbortController()
    request.current = { selection, controller }
    setObservation({ selection, trace: { status: 'loading' } })
    try {
      const value = await workspaceApi.getRunQueue(savedRun, station.id, replication, controller.signal)
      if (controller.signal.aborted) return
      if (value?.queue?.station_id !== station.id || value.seed !== replica.seed ||
        value.horizon_minutes !== result.horizon_minutes || value.replication !== replication ||
        !validQueuePoints(value.queue.points, value.horizon_minutes)) {
        throw new Error('La cronología recibida pertenece a otra selección.')
      }
      setObservation({ selection, trace: { status: 'ready', value } })
    } catch (error) {
      if (controller.signal.aborted) return
      const message = error instanceof WorkspaceError && error.status === 409
        ? 'El motor disponible no pudo reproducir esta réplica guardada.'
        : error instanceof Error ? error.message : 'No se pudo consultar la cronología. Vuelve a intentar.'
      setObservation({ selection, trace: { status: 'error', message } })
    } finally {
      if (request.current?.controller === controller) request.current = null
    }
  }

  if (!replica || !station) return null
  return (
    <section className="results-inspector" id={resultInspectorId} aria-labelledby={resultInspectorHeadingId}>
      <header className="results-inspector__heading">
        <Activity size={22} aria-hidden="true" />
        <div>
          <h3 id={resultInspectorHeadingId} tabIndex={-1}>Inspección por estación</h3>
          <p>Examina las métricas de una réplica y consulta cuándo se formó su cola.</p>
        </div>
      </header>
      <div className="results-inspector__toolbar">
        <label>Estación a inspeccionar
          <select value={stationId} onChange={(event) => onSelect({ stationId: event.currentTarget.value, replication })}>
            {replica.stations.map((option) => <option key={option.id} value={option.id}>{stationLabel(option, replica.stations)}</option>)}
          </select>
        </label>
        <label>Réplica a inspeccionar
          <select value={replication} onChange={(event) => {
            const number = Number(event.currentTarget.value)
            const stations = result.replications[number - 1]?.stations
            if (!stations) return
            onSelect({
              replication: number,
              stationId: stations.some(({ id }) => id === stationId) ? stationId : stations[0]?.id ?? '',
            })
          }}>
            {result.replications.map(({ seed }, index) => <option key={seed} value={index + 1}>{index + 1} · semilla {seed}</option>)}
          </select>
        </label>
        {savedRun && (
          <button type="button" className="button button--primary" onClick={() => void loadTrace()} aria-disabled={trace?.status === 'loading' || undefined}>
            <Clock3 size={16} aria-hidden="true" />
            {trace?.status === 'loading' ? 'Reconstruyendo…' : 'Ver cronología'}
          </button>
        )}
      </div>
      <dl className="results-inspector__readings">
        <div><dt>Utilización</dt><dd>{formatNumber(station.utilization * 100)} <span>%</span></dd></div>
        <div><dt>Cola media</dt><dd>{formatNumber(station.mean_queue_length)} <span>ent.</span></dd></div>
        <div><dt>Cola máxima</dt><dd>{formatNumber(station.max_queue_length)} <span>ent.</span></dd></div>
      </dl>
      {!savedRun && <p className="results-inspector__note">Para consultar la cronología, guarda el escenario en un proyecto y elige «Ejecutar y guardar».</p>}
      <p className="sr-only" role="status">{trace?.status === 'loading' ? 'Reconstruyendo cronología.' : trace?.status === 'ready' ? 'Cronología disponible.' : ''}</p>
      {trace?.status === 'error' && <p role="alert" className="results-inspector__error">{trace.message}</p>}
      {trace?.status === 'ready' && (
        <QueueReplay
          key={`${station.id}/${replication}`}
          id={`${id}-cronologia`}
          heading={`Cola de ${stationLabel(station, replica.stations)}`}
          subtitle="Entidades en espera en esta estación. SimPy reconstruyó la réplica guardada con su semilla original."
          label={`Réplica ${replication}`}
          points={trace.value.queue.points}
          horizon={trace.value.horizon_minutes}
          showPeakJump
        />
      )}
    </section>
  )
}
