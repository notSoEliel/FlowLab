import { EmptyFlow } from './MotionHero'
import { useMemo, useState } from 'react'
import { ArrowRight, BarChart3, ChartNoAxesCombined, Clock3, Download, Gauge, Hourglass } from 'lucide-react'
import type { ReactNode } from 'react'
import { ResultInspector, resultInspectorHeadingId, resultInspectorId, stationLabel } from './ResultInspector'
import type { ResultSelection } from './ResultInspector'
import { downloadResultCsv } from './resultCsv'
import type { SimulationResult } from './simulation'
import { bottleneck, formatNumber, stationMetrics } from './simulation'
import type { RunLocation } from './workspaceApi'

export type RunStatus = 'ready' | 'running' | 'complete' | 'stale' | 'failed'

export type ResultDestinations = { openStation: (stationId: string) => boolean }

type ResultsProps = {
  result: SimulationResult | null
  status: RunStatus
  context?: string
  savedRun?: RunLocation | null
  comparisonActions?: ReactNode
  children?: ReactNode | ((destinations: ResultDestinations) => ReactNode)
}

const placeholders = {
  ready: 'Ejecuta el modelo para obtener los indicadores del proceso.',
  running: 'El motor está procesando las estaciones y las colas del modelo.',
  complete: 'La simulación terminó sin indicadores para mostrar.',
  stale: 'El modelo cambió. Ejecuta la simulación para actualizar los resultados.',
  failed: 'Corrige la configuración o intenta ejecutar el modelo otra vez.',
}

function Indicator({
  metric,
  label,
  value,
  unit,
  icon: Icon,
}: {
  metric: string
  label: string
  value: number | null
  unit: string
  icon: typeof Gauge
}) {
  return (
    <div className="indicator" id={`result-metric-${metric}`} tabIndex={-1}>
      <dt><Icon size={16} aria-hidden="true" />{label}</dt>
      <dd>
        {formatNumber(value)} {value === null ? <span className="sr-only">Sin dato</span> : <span>{unit}</span>}
      </dd>
    </div>
  )
}

export function Results({ result, status, context, savedRun, comparisonActions, children }: ResultsProps) {
  const [inspector, setInspector] = useState<{ result: SimulationResult; selection: ResultSelection } | null>(null)
  const { stations, priority, defaults } = useMemo(() => {
    const stations = result ? stationMetrics(result) : []
    const priority = bottleneck(stations)
    return {
      stations,
      priority,
      defaults: { stationId: priority?.id ?? result?.replications[0]?.stations[0]?.id ?? '', replication: 1 },
    }
  }, [result])
  const replicas = result?.replications.length ?? 0
  const summary = result?.summary
  const priorityLabel = priority ? stationLabel(priority, stations) : ''
  const selection = inspector?.result === result ? inspector.selection : defaults

  function selectInspector(next: ResultSelection) {
    if (result && (next.stationId !== selection.stationId || next.replication !== selection.replication)) {
      setInspector({ result, selection: next })
    }
  }

  function openStation(stationId: string) {
    if (!result?.replications[selection.replication - 1]?.stations.some(({ id }) => id === stationId)) return false
    selectInspector({ ...selection, stationId })
    document.getElementById(resultInspectorHeadingId)?.focus()
    return true
  }

  return (
    <section className="results frame" aria-labelledby="result-title" id="resultados" aria-busy={status === 'running'}>
      <header className="results__header">
        <div>
          <h2 id="result-title">Resultados de la simulación</h2>
          <p>
            {result
              ? `${formatNumber(result.horizon_minutes)} min de horizonte / semilla ${result.seed} / ${replicas} ${replicas === 1 ? 'réplica' : 'réplicas'}`
              : 'Rendimiento, tiempos de espera y utilización'}
          </p>
        </div>
        {result && (
          <div className="results__actions">
            <span className="result-badge"><span /> {context || 'Ejecución completada'}</span>
            {comparisonActions}
            <button type="button" className="button button--secondary" onClick={() => downloadResultCsv(result, savedRun?.runId)}>
              <Download size={15} aria-hidden="true" /> Descargar CSV
            </button>
          </div>
        )}
      </header>
      {result && summary ? (
        <>
          <dl className="indicator-strip">
            <Indicator metric="throughput" label="Rendimiento" value={summary.throughput_mean_per_hour} unit="ent./h" icon={Gauge} />
            <Indicator metric="mean_wait" label="Espera promedio" value={summary.mean_wait_minutes} unit="min" icon={Hourglass} />
            <Indicator metric="mean_total" label="Tiempo en el sistema" value={summary.mean_time_in_system_minutes} unit="min" icon={Clock3} />
            <Indicator metric="completed" label={replicas > 1 ? 'Completadas por réplica' : 'Entidades completadas'} value={summary.completed_mean} unit="ent." icon={ChartNoAxesCombined} />
          </dl>
          <div className="results__details">
            <section className="results__report" aria-labelledby="station-result-title">
              <h3 id="station-result-title">Carga por estación</h3>
              <div className="results-table">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Estación</th>
                      <th scope="col">Utilización</th>
                      <th scope="col">Cola media</th>
                      <th scope="col">Cola máxima</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stations.map((station) => {
                      const label = stationLabel(station, stations)
                      return (
                        <tr key={station.id}>
                          <th scope="row">
                            <button type="button" className="results-table__inspect" aria-controls={resultInspectorId}
                              aria-label={`Inspeccionar ${label}`} onClick={() => openStation(station.id)}
                            >{label}</button>
                          </th>
                          <td>
                            <div className="usage-cell">
                              <meter
                                min={0}
                                max={1}
                                value={station.utilization}
                                className={station.id === priority?.id ? 'usage-meter usage-meter--priority' : 'usage-meter'}
                                aria-label={`Utilización de ${label}`}
                              />
                              <span>{formatNumber(station.utilization * 100)} %</span>
                            </div>
                          </td>
                          <td>{formatNumber(station.mean_queue_length)} ent.</td>
                          <td>{formatNumber(station.max_queue_length)} ent.</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="results__diagnostic" aria-labelledby="diagnostic-title">
              <h3 id="diagnostic-title">Diagnóstico de colas</h3>
              {priority ? (
                <button type="button" className="diagnostic-signal diagnostic-signal--priority results-diagnostic__inspect"
                  aria-controls={resultInspectorId} onClick={() => openStation(priority.id)}
                >
                  <span>{`Posible cuello de botella: ${priorityLabel}`}</span>
                  <span className="sr-only">. Inspeccionar estación.</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              ) : (
                <p className="diagnostic-signal">Sin colas observadas</p>
              )}
              <p className="diagnostic-explanation">
                {priority ? 'La estación tiene la mayor cola media observada. En un empate se prioriza la mayor utilización.' : 'Ninguna estación registró una cola media positiva durante el horizonte.'}
              </p>
              <dl className="diagnostic-stats">
                <div>
                  <dt>{replicas > 1 ? 'Admitidas por réplica' : 'Entidades admitidas'}</dt>
                  <dd>{formatNumber(summary.completed_mean + summary.pending_mean)}</dd>
                </div>
                <div id="result-metric-pending" tabIndex={-1}>
                  <dt>{replicas > 1 ? 'Pendientes por réplica' : 'Entidades pendientes'}</dt>
                  <dd>{formatNumber(summary.pending_mean)}</dd>
                </div>
                <div>
                  <dt>Desviación del rendimiento</dt>
                  <dd>{summary.throughput_sd_per_hour === null ? 'Requiere 2 réplicas' : `${formatNumber(summary.throughput_sd_per_hour)} ent./h`}</dd>
                </div>
              </dl>
            </section>
          </div>
          <p className="results__note">
            La espera y el tiempo en el sistema se calculan sobre salidas completadas.
            {replicas > 1 && ' La tabla resume las réplicas y muestra el pico de cola más alto.'}
          </p>
          <ResultInspector key={savedRun?.runId ?? 'manual'} result={result}
            selection={selection} onSelect={selectInspector} savedRun={savedRun}
          />
        </>
      ) : (
        <div className="results-placeholder">
          {status === 'running' ? <progress aria-label="Simulación en curso" /> : status === 'ready' ? <EmptyFlow /> : <BarChart3 size={24} aria-hidden="true" />}
          <p>{placeholders[status]}</p>
        </div>
      )}
      {typeof children === 'function' ? children({ openStation }) : children}
    </section>
  )
}
