import { useEffect, useId, useRef, useState } from 'react'
import { Activity, Clock3 } from 'lucide-react'
import { QueueReplay } from './ClinicReplay'
import { formatNumber } from './simulation'
import type { SimulationResult } from './simulation'
import { workspaceApi, WorkspaceError } from './workspaceApi'
import type { RunLocation, RunQueue } from './workspaceApi'
import './result-inspector.css'

type TraceState =
  | { status: 'loading' }
  | { status: 'ready'; value: RunQueue }
  | { status: 'error'; message: string }

export function ResultInspector({ result, initialStation, savedRun }: {
  result: SimulationResult
  initialStation?: string
  savedRun?: RunLocation | null
}) {
  const id = useId()
  const [replication, setReplication] = useState(1)
  const [stationId, setStationId] = useState(initialStation ?? result.replications[0]?.stations[0]?.id ?? '')
  const [trace, setTrace] = useState<TraceState | null>(null)
  const request = useRef<AbortController | null>(null)
  const replica = result.replications[replication - 1]
  const station = replica?.stations.find(({ id }) => id === stationId)

  useEffect(() => () => request.current?.abort(), [])

  function clearTrace() {
    request.current?.abort()
    request.current = null
    setTrace(null)
  }

  async function loadTrace() {
    if (!savedRun || !station || !replica || request.current) return
    const controller = new AbortController()
    request.current = controller
    setTrace({ status: 'loading' })
    try {
      const value = await workspaceApi.getRunQueue(savedRun, station.id, replication, controller.signal)
      if (controller.signal.aborted) return
      if (value.queue.station_id !== station.id || value.seed !== replica.seed ||
        value.horizon_minutes !== result.horizon_minutes || value.replication !== replication) {
        throw new Error('La cronología recibida pertenece a otra selección.')
      }
      setTrace({ status: 'ready', value })
    } catch (error) {
      if (controller.signal.aborted) return
      const message = error instanceof WorkspaceError && error.status === 409
        ? 'El motor disponible no pudo reproducir esta réplica guardada.'
        : error instanceof Error ? error.message : 'No se pudo consultar la cronología. Vuelve a intentar.'
      setTrace({ status: 'error', message })
    } finally {
      if (request.current === controller) request.current = null
    }
  }

  if (!replica || !station) return null
  return (
    <section className="results-inspector" aria-labelledby={`${id}-title`}>
      <header className="results-inspector__heading">
        <Activity size={22} aria-hidden="true" />
        <div>
          <h3 id={`${id}-title`}>Inspección por estación</h3>
          <p>Examina las métricas de una réplica y consulta cuándo se formó su cola.</p>
        </div>
      </header>
      <div className="results-inspector__toolbar">
        <label>Estación a inspeccionar
          <select value={stationId} onChange={(event) => { clearTrace(); setStationId(event.currentTarget.value) }}>
            {replica.stations.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label>Réplica a inspeccionar
          <select value={replication} onChange={(event) => {
            const number = Number(event.currentTarget.value)
            const stations = result.replications[number - 1]?.stations
            clearTrace()
            setReplication(number)
            if (stations && !stations.some(({ id }) => id === stationId)) setStationId(stations[0]?.id ?? '')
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
      {!savedRun && <p className="results-inspector__note">La cronología está disponible en las ejecuciones guardadas del proyecto.</p>}
      <p className="sr-only" role="status">{trace?.status === 'loading' ? 'Reconstruyendo cronología.' : trace?.status === 'ready' ? 'Cronología disponible.' : ''}</p>
      {trace?.status === 'error' && <p role="alert" className="results-inspector__error">{trace.message}</p>}
      {trace?.status === 'ready' && (
        <QueueReplay
          key={`${station.id}/${replication}`}
          id={`${id}-cronologia`}
          heading={`Cola de ${station.name}`}
          subtitle="Entidades en espera en esta estación. SimPy reconstruyó la réplica guardada con su semilla original."
          label={`Réplica ${replication}`}
          points={trace.value.queue.points}
          horizon={trace.value.horizon_minutes}
        />
      )}
    </section>
  )
}
