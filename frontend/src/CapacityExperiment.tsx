import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { OperationalGoals } from './OperationalGoalPanel'
import { isStochastic } from './operationalGoals'
import { formatNumber } from './simulation'
import { workspaceApi, WorkspaceError } from './workspaceApi'
import type { CapacitySweep, Scenario } from './workspaceApi'
import './experiments.css'

const maximumVisits = 100_000

export default function CapacityExperiment({ projectId, scenario, onSessionExpired }: {
  projectId: string
  scenario: Scenario
  onSessionExpired: () => void
}) {
  const id = useId()
  const [stationId, setStationId] = useState(scenario.config.stations[0]?.id ?? '')
  const request = useRef<AbortController | null>(null)
  const [output, setOutput] = useState<CapacitySweep | null>(null)
  const [pending, setPending] = useState(false)
  const [feedback, setFeedback] = useState('')
  const station = scenario.config.stations.find(({ id }) => id === stationId)

  useEffect(() => () => request.current?.abort(), [])

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!station || request.current) return
    const fields = new FormData(event.currentTarget)
    const from = Number(fields.get('from'))
    const to = Number(fields.get('to'))
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to > 64 ||
        to - from < 1 || to - from > 4 || station.capacity < from || station.capacity > to) {
      setFeedback(`Elige entre 2 y 5 capacidades consecutivas de 1 a 64. Incluye la capacidad guardada (${station.capacity}).`)
      return
    }
    const capacities = Array.from({ length: to - from + 1 }, (_, index) => from + index)
    const { arrivals, stations, replications } = scenario.config
    if (arrivals.interval && capacities.length * arrivals.limit * stations.length * replications > maximumVisits) {
      setFeedback('El rango supera 100 000 visitas posibles. Reduce el rango, las llegadas o las réplicas del escenario.')
      return
    }

    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setFeedback('')
    setOutput(null)
    try {
      const result = await workspaceApi.sweepCapacity(projectId, scenario.id, station.id, capacities, controller.signal)
      if (controller.signal.aborted) return
      if (result.scenario_version_id !== scenario.scenario_version_id || result.station_id !== station.id ||
          result.baseline_capacity !== station.capacity || result.variants.length !== capacities.length ||
          result.variants.some(({ capacity }, index) => capacity !== capacities[index])) {
        throw new Error('La versión guardada cambió. Vuelve a abrir el escenario para repetir el barrido.')
      }
      setOutput(result)
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof WorkspaceError && error.status === 401) onSessionExpired()
      else if (error instanceof WorkspaceError && error.status === 503) setFeedback('El barrido no pudo terminar. Prueba un intervalo más corto.')
      else setFeedback(error instanceof Error ? error.message : 'No se pudo completar el barrido. Vuelve a intentar.')
    } finally {
      if (request.current === controller) {
        request.current = null
        if (!controller.signal.aborted) setPending(false)
      }
    }
  }

  if (!station) return null
  const from = Math.min(station.capacity, 62)
  return (
    <section className="capacity-study" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>Sensibilidad a la capacidad</h3>
      <p>Compara de 2 a 5 capacidades de una estación en la versión guardada de {scenario.name}.</p>
      <form className="experiment-form" onSubmit={(event) => void run(event)}>
        <div className="field">
          <label htmlFor={`${id}-station`}>Estación del barrido</label>
          <select id={`${id}-station`} value={stationId} disabled={pending} onChange={(event) => {
            setStationId(event.currentTarget.value)
            setFeedback('')
            setOutput(null)
          }}>
            {scenario.config.stations.map(({ id, name }, index) => <option key={id} value={id}>{index + 1}. {name}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-from`}>Desde (recursos)</label>
          <input key={`${stationId}-from`} id={`${id}-from`} type="number" name="from" min="1" max="64" step="1" defaultValue={from} required disabled={pending} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-to`}>Hasta (recursos)</label>
          <input key={`${stationId}-to`} id={`${id}-to`} type="number" name="to" min="1" max="64" step="1" defaultValue={from + 2} required disabled={pending} />
        </div>
        <button type="submit" className="button button--primary" aria-disabled={pending || undefined}>Ejecutar barrido</button>
      </form>
      <p role="status">{pending ? 'Ejecutando alternativas con SimPy…' : output ? 'Barrido completado.' : ''}</p>
      {feedback && <p className="run-error" role="alert">{feedback}</p>}
      {output && <>
        <CapacityReadings sweep={output} />
        <OperationalGoals getSamples={async () => output.variants.map(({ capacity, result }) => ({
          label: `${capacity} ${capacity === 1 ? 'recurso' : 'recursos'}`, result, stochastic: isStochastic(scenario.config),
        }))} />
      </>}
    </section>
  )
}

function CapacityReadings({ sweep }: { sweep: CapacitySweep }) {
  const id = useId()
  const highestWait = Math.max(1, ...sweep.variants.map(({ result }) => result.summary.mean_wait_minutes ?? 0))
  const highestCompleted = Math.max(1, ...sweep.variants.map(({ result }) => result.summary.completed_mean))
  const seeds = sweep.variants[0]?.result.replications.map(({ seed }) => seed).join(', ')

  return (
    <div className="capacity-readings">
      <div className="experiment-table" tabIndex={0} role="region" aria-labelledby={id}>
        <table role="table">
          <caption id={id}>Efecto por capacidad en {sweep.station_name}</caption>
          <thead role="rowgroup"><tr role="row"><th scope="col">Recursos</th><th scope="col">Espera media (min)</th><th scope="col">Completadas</th>
            <th scope="col">Rendimiento (ent./h)</th><th scope="col">Cambio vs. base, IC 95 %</th></tr></thead>
          <tbody role="rowgroup">{sweep.variants.map(({ capacity, result, throughput_comparison: interval }) => (
            <tr role="row" key={capacity}>
              <th scope="row" role="rowheader">{capacity}<span className="experiment-mobile-label" aria-hidden="true"> {capacity === 1 ? 'recurso' : 'recursos'}</span>{capacity === sweep.baseline_capacity && <> <span className="capacity-base">Base</span></>}</th>
              <BarValue label="Espera media (min)" value={result.summary.mean_wait_minutes} max={highestWait} className="capacity-bar--wait" />
              <BarValue label="Completadas" value={result.summary.completed_mean} max={highestCompleted} className="capacity-bar--out" />
              <td role="cell"><span className="experiment-mobile-label" aria-hidden="true">Rendimiento (ent./h)</span>{formatNumber(result.summary.throughput_mean_per_hour)}</td>
              <td role="cell"><span className="experiment-mobile-label" aria-hidden="true">Cambio vs. base, IC 95 %</span>{interval?.lower != null && interval.upper != null
                ? `${formatNumber(interval.lower)} a ${formatNumber(interval.upper)} ent./h`
                : capacity === sweep.baseline_capacity ? 'Base' : 'Descriptivo'}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p className="experiment-note">Cambió solo la capacidad. Cada columna de barras usa su propia unidad y escala. Los intervalos de rendimiento corresponden a cada contraste con la base.</p>
      <p className="experiment-note">Motor {sweep.engine_version}. Semillas de réplica {seeds}.</p>
    </div>
  )
}

function BarValue({ label, value, max, className }: { label: string; value: number | null; max: number; className: string }) {
  return <td role="cell"><span className="experiment-mobile-label" aria-hidden="true">{label}</span>{value === null ? 'Sin dato' : <>
    <strong>{formatNumber(value)}</strong>
    <span aria-hidden="true" className={`capacity-bar ${className}`}><i style={{ inlineSize: `${100 * value / max}%` }} /></span>
  </>}</td>
}
