import { useEffect, useId, useRef, useState } from 'react'
import { QueueComparison } from './QueueComparison'
import { exactMinute } from './queueTimeline'
import { workspaceApi, WorkspaceError } from './workspaceApi'
import type { RunChoice, RunComparisonResult, RunQueue } from './workspaceApi'
import './private-queue-comparison.css'

type Props = {
  result: RunComparisonResult
  projectId: string
  disabled: boolean
  onSessionExpired: () => void
}

type Selection = { stationId: string; baseline: number; alternative: number }
type QueueSource = { run: RunChoice; side: 'base' | 'alternativa'; replication: number; seed: number; horizon: number }

type SeriesState =
  | { status: 'loading' }
  | { status: 'ready'; baseline: RunQueue; alternative: RunQueue }
  | { status: 'error'; message: string }

function commonStations({ baseline_config, alternative_config }: RunComparisonResult) {
  const alternativeNames = new Map(alternative_config.stations.map(({ id, name }) => [id, name]))
  return baseline_config.stations.flatMap(({ id, name }, index) => {
    const alternativeName = alternativeNames.get(id)
    return alternativeName === undefined ? [] : [{ id, order: index + 1, baselineName: name, alternativeName }]
  })
}

function firstReplicas(baseline: number[], alternative: number[]) {
  for (const [index, seed] of baseline.entries()) {
    const match = alternative.indexOf(seed)
    if (match >= 0) return { baseline: index + 1, alternative: match + 1 }
  }
  return { baseline: 1, alternative: 1 }
}

function compatibleQueue(value: RunQueue, stationId: string, source: QueueSource) {
  const points = value?.queue?.points
  return value?.queue?.station_id === stationId && value.replication === source.replication
    && value.seed === source.seed && value.horizon_minutes === source.horizon && source.horizon > 0
    && Array.isArray(points) && points.length >= 2 && points[0]?.minute === 0
    && points.at(-1)?.minute === source.horizon && points.at(-1)?.waiting === points.at(-2)?.waiting
    && points.every((point, index) => Number.isFinite(point?.minute) && Number.isSafeInteger(point?.waiting)
      && point.waiting >= 0 && (index === 0 || point.minute > (points[index - 1]?.minute ?? 0)))
}

async function reconstruct(projectId: string, stationId: string, source: QueueSource, signal: AbortSignal) {
  let value: RunQueue
  try {
    const { scenario_id: scenarioId, id: runId } = source.run
    value = await workspaceApi.getRunQueue({ projectId, scenarioId, runId }, stationId, source.replication, signal)
  } catch (error) {
    if (error instanceof WorkspaceError) {
      if (error.status === 401) throw error
      if (error.status === 404) {
        throw new Error(`La cronología de la réplica ${source.side} ya no está disponible.`, { cause: error })
      }
      if (error.status === 409) {
        throw new Error(`La cronología de la réplica ${source.side} es incompatible con el motor disponible.`, { cause: error })
      }
    }
    throw new Error(`No se pudo consultar la cronología de la réplica ${source.side}. Vuelve a intentarlo.`, { cause: error })
  }
  if (!compatibleQueue(value, stationId, source)) {
    throw new Error(`La cronología recibida para la réplica ${source.side} no corresponde a la selección.`)
  }
  return value
}

function ReplicaPicker({ id, label, seeds, replication, disabled, onChange }: {
  id: string
  label: string
  seeds: number[]
  replication: number
  disabled: boolean
  onChange: (replication: number) => void
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} disabled={disabled} value={replication} onChange={(event) => onChange(Number(event.currentTarget.value))}>
        {seeds.map((seed, index) => (
          <option key={index} value={index + 1}>{index + 1} · semilla {seed}</option>
        ))}
      </select>
    </div>
  )
}

function QueueComparisonPanel({ result, projectId, disabled, onSessionExpired }: Props) {
  const id = useId()
  const stations = commonStations(result)
  const [selection, setSelection] = useState<Selection>(() => ({
    stationId: stations[0]?.id ?? '',
    ...firstReplicas(result.baseline_seeds, result.alternative_seeds),
  }))
  const [series, setSeries] = useState<SeriesState | null>(null)
  const request = useRef<AbortController | null>(null)
  const station = stations.find((item) => item.id === selection.stationId)
  const baselineSeed = result.baseline_seeds[selection.baseline - 1]
  const alternativeSeed = result.alternative_seeds[selection.alternative - 1]
  const baselineHorizon = result.baseline_config.horizon_minutes
  const alternativeHorizon = result.alternative_config.horizon_minutes
  const loading = series?.status === 'loading'
  const hasReplicas = baselineSeed !== undefined && alternativeSeed !== undefined

  useEffect(() => () => request.current?.abort(), [])

  function select(changes: Partial<Selection>) {
    request.current?.abort()
    request.current = null
    setSeries(null)
    setSelection((current) => ({ ...current, ...changes }))
  }

  async function load() {
    if (disabled || !station || baselineSeed === undefined || alternativeSeed === undefined || request.current) return
    const controller = new AbortController()
    request.current = controller
    setSeries({ status: 'loading' })
    try {
      const [baseline, alternative] = await Promise.all([
        reconstruct(projectId, station.id, {
          run: result.baseline, side: 'base', replication: selection.baseline, seed: baselineSeed, horizon: baselineHorizon,
        }, controller.signal),
        reconstruct(projectId, station.id, {
          run: result.alternative, side: 'alternativa', replication: selection.alternative, seed: alternativeSeed, horizon: alternativeHorizon,
        }, controller.signal),
      ])
      if (!controller.signal.aborted) setSeries({ status: 'ready', baseline, alternative })
    } catch (error) {
      if (controller.signal.aborted) return
      controller.abort()
      if (error instanceof WorkspaceError && error.status === 401) onSessionExpired()
      else setSeries({
        status: 'error',
        message: error instanceof Error ? error.message : 'No se pudieron consultar las cronologías. Vuelve a intentarlo.',
      })
    } finally {
      if (request.current === controller) request.current = null
    }
  }

  return (
    <section className="private-queue-comparison" aria-labelledby={`${id}-heading`}>
      <h4 id={`${id}-heading`}>Comparación de colas guardadas</h4>
      {!station ? <p className="private-queue-comparison__note">Estas ejecuciones no tienen estaciones con el mismo identificador.</p>
        : !hasReplicas ? <p className="private-queue-comparison__note">Faltan los datos de las réplicas guardadas.</p>
          : (
            <>
              <p className="private-queue-comparison__note private-queue-comparison__instruction">Elige una estación y una réplica de cada ejecución para superponer sus colas.</p>
              <form className="private-queue-comparison__controls" onSubmit={(event) => { event.preventDefault(); void load() }}>
                <div className="field">
                  <label htmlFor={`${id}-station`}>Estación común</label>
                  <select id={`${id}-station`} disabled={disabled} value={selection.stationId}
                    onChange={(event) => select({ stationId: event.currentTarget.value })}>
                    {stations.map(({ id: stationId, order, baselineName, alternativeName }) => (
                      <option key={stationId} value={stationId}>
                        {order}. {baselineName}{baselineName !== alternativeName && ` / ${alternativeName}`}
                      </option>
                    ))}
                  </select>
                </div>
                <ReplicaPicker id={`${id}-baseline`} label="Réplica base" seeds={result.baseline_seeds}
                  replication={selection.baseline} disabled={disabled} onChange={(replication) => select({ baseline: replication })} />
                <ReplicaPicker id={`${id}-alternative`} label="Réplica alternativa" seeds={result.alternative_seeds}
                  replication={selection.alternative} disabled={disabled} onChange={(replication) => select({ alternative: replication })} />
                <button type="submit" className="button button--secondary" disabled={disabled} aria-disabled={loading || undefined}>
                  {series?.status === 'error' ? 'Reintentar cronologías' : 'Ver cronologías'}
                </button>
              </form>
              {station.baselineName !== station.alternativeName && (
                <dl className="private-queue-comparison__names">
                  <div><dt>Base</dt><dd>{station.baselineName}</dd></div>
                  <div><dt>Alternativa</dt><dd>{station.alternativeName}</dd></div>
                </dl>
              )}
              <p role="status" className="private-queue-comparison__note">
                {loading ? 'Reconstruyendo las réplicas elegidas…'
                  : series?.status === 'ready' ? <span className="sr-only">Cronologías disponibles.</span> : null}
              </p>
              <p role="alert" className="private-queue-comparison__error">
                {series?.status === 'error' ? series.message : null}
              </p>
              {series?.status === 'ready' && (
                <>
                  {baselineHorizon !== alternativeHorizon && (
                    <p className="private-queue-comparison__note">
                      Ambas réplicas son comparables desde el minuto 0 hasta antes del {exactMinute.format(Math.min(baselineHorizon, alternativeHorizon))}.
                    </p>
                  )}
                  <QueueComparison id={`${id}-colas`}
                    baseline={{
                      label: `${station.baselineName} · réplica ${series.baseline.replication} · semilla ${series.baseline.seed}`,
                      points: series.baseline.queue.points, horizon: series.baseline.horizon_minutes,
                    }}
                    alternative={{
                      label: `${station.alternativeName} · réplica ${series.alternative.replication} · semilla ${series.alternative.seed}`,
                      points: series.alternative.queue.points, horizon: series.alternative.horizon_minutes,
                    }}
                  />
                </>
              )}
            </>
          )}
    </section>
  )
}

export function PrivateQueueComparison(props: Props) {
  const { baseline, alternative } = props.result
  return <QueueComparisonPanel key={`${props.projectId}:${baseline.id}:${alternative.id}`} {...props} />
}
