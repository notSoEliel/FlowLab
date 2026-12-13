import { useId, useMemo } from 'react'
import type { QueuePoint } from './clinicDemo'
import { QueueCursorControls } from './ClinicReplay'
import {
  buildQueueGraph, comparisonWaiting, firstQueuePeak, exactMinute, firstWaitingMinute, queueGridPath, queuePlotHeight,
  queuePlotWidth, useQueueTimeline,
} from './queueTimeline'
import { formatNumber } from './simulation'

type QueueSeries = {
  label: string
  points: readonly QueuePoint[]
  horizon: number
}

type QueueComparisonProps = {
  baseline: QueueSeries
  alternative: QueueSeries
  onMinuteChange?: (minute: number) => void
  id?: string
  startAtFirstWait?: boolean
  clinicPresentation?: boolean
}

function formatReading(waiting: number | null) {
  return waiting === null ? 'Sin dato' : formatNumber(waiting)
}

function QueueCurve({ graph, reading, cutoff, lastPoint, minute, alternative }: {
  graph: ReturnType<typeof buildQueueGraph>
  reading: number | null
  cutoff: number | null
  lastPoint: QueuePoint | undefined
  minute: number
  alternative: boolean
}) {
  const cursorX = graph.x(minute)
  const markerY = reading === null ? null : graph.y(reading)
  const cutoffX = cutoff === null ? null : graph.x(cutoff)
  return (
    <g className={alternative ? 'queue-comparison__curve--alternative' : 'queue-comparison__curve--baseline'}>
      <path className="queue-comparison__step" d={graph.path} />
      {cutoffX !== null && lastPoint && (
        <>
          <line className="queue-comparison__cutoff" x1={cutoffX} x2={cutoffX} y1="2" y2={queuePlotHeight} />
          <rect className="queue-comparison__end" x={cutoffX - 3.5} y={graph.y(lastPoint.waiting) - 3.5} width="7" height="7" />
        </>
      )}
      {markerY !== null && (alternative ? (
        <path className="queue-comparison__marker" d={`M ${cursorX} ${markerY - 6} l 6 6 -6 6 -6 -6 Z`} />
      ) : (
        <circle className="queue-comparison__marker" cx={cursorX} cy={markerY} r="4.5" />
      ))}
    </g>
  )
}

function WaitingRoom({ waiting, maximum }: { waiting: number; maximum: number }) {
  // One silhouette per waiting person. The available positions represent the observed peak.
  return <span className="waiting-room" aria-hidden="true">
    {Array.from({ length: Math.min(maximum, 10) }, (_, i) => (
      <svg key={i} data-occupied={i < waiting} viewBox="0 0 36 50">
        <path className="bench" d="M3 28v10h30V28M8 38v9m20-9v9" fill="none" strokeWidth="3" strokeLinecap="round" />
        <g><circle cx="18" cy="10" r="7" />
          <path d="M6 34v-6a12 10 0 0 1 24 0v6z" /></g>
      </svg>
    ))}
  </span>
}

export function QueueComparison({
  baseline, alternative, onMinuteChange, id = 'comparacion-colas', startAtFirstWait, clinicPresentation,
}: QueueComparisonProps) {
  const baseId = useId()
  const horizon = Math.max(baseline.horizon, alternative.horizon)
  const baselineCutoff = baseline.horizon < horizon ? baseline.horizon : null
  const alternativeCutoff = alternative.horizon < horizon ? alternative.horizon : null
  const firstBaseline = useMemo(() => firstWaitingMinute(baseline.points, baseline.horizon), [baseline.points, baseline.horizon])
  const firstAlternative = useMemo(
    () => firstWaitingMinute(alternative.points, alternative.horizon),
    [alternative.points, alternative.horizon],
  )
  const firstWaiting = firstBaseline !== null && firstAlternative !== null
    ? Math.min(firstBaseline, firstAlternative) : firstBaseline ?? firstAlternative
  const peak = useMemo(() => clinicPresentation ? firstQueuePeak(baseline.points, baseline.horizon) : null,
    [clinicPresentation, baseline.points, baseline.horizon])
  const landmarks = useMemo(
    () => [firstWaiting, baselineCutoff, alternativeCutoff, peak?.minute ?? null],
    [firstWaiting, baselineCutoff, alternativeCutoff, peak],
  )
  const maximum = useMemo(
    () => [baseline.points, alternative.points].reduce(
      (highest, points) => points.reduce((peak, point) => Math.max(peak, point.waiting), highest),
      1,
    ),
    [baseline.points, alternative.points],
  )
  const baselineGraph = useMemo(() => buildQueueGraph(baseline.points, horizon, maximum), [baseline.points, horizon, maximum])
  const alternativeGraph = useMemo(() => buildQueueGraph(alternative.points, horizon, maximum), [alternative.points, horizon, maximum])
  const timeline = useQueueTimeline(horizon, landmarks, onMinuteChange, startAtFirstWait ? firstWaiting ?? 0 : 0)
  const minuteText = exactMinute.format(timeline.minute)
  const horizonText = exactMinute.format(horizon)
  const baselineReading = comparisonWaiting(baseline.points, timeline.minute, baselineCutoff)
  const alternativeReading = comparisonWaiting(alternative.points, timeline.minute, alternativeCutoff)
  const cursorX = baselineGraph.x(timeline.minute)
  const rows = [
    { key: 'baseline', name: 'Base', label: baseline.label, waiting: baselineReading, cutoff: baselineCutoff },
    { key: 'alternative', name: 'Alternativa', label: alternative.label, waiting: alternativeReading, cutoff: alternativeCutoff },
  ]

  return (
    <section className="intervalo-replay queue-comparison" id={id} aria-labelledby={`${baseId}-heading`} tabIndex={-1}>
      <header className="intervalo-replay__header">
        <div>
          <h2 id={`${baseId}-heading`}>Compara las colas en el mismo minuto</h2>
          <p>Usa el cursor para ver cuántas entidades esperan en cada escenario.</p>
        </div>
      </header>
      <figure className="intervalo-replay__figure">
        <ul className="queue-comparison__legend" aria-label="Series de la gráfica">
          {rows.map((row) => (
            <li key={row.key}>
              <span className={`queue-comparison__swatch queue-comparison__curve--${row.key}`} aria-hidden="true" />
              {clinicPresentation && row.waiting !== null ? <>
                <strong>{row.label}</strong>
                <WaitingRoom waiting={row.waiting} maximum={maximum} />
                <span>{formatReading(row.waiting)} en cola</span>
              </> : <><strong>{row.name}</strong> · {row.label}</>}
            </li>
          ))}
        </ul>
        <div className="intervalo-replay__plot">
          <div className="intervalo-replay__y-labels" aria-hidden="true">
            <span>{formatNumber(maximum)}</span><span>{formatNumber(maximum / 2)}</span><span>0</span>
          </div>
          <svg role="img" aria-labelledby={`${baseId}-chart-title ${baseId}-chart-description`}
            viewBox={`0 0 ${queuePlotWidth} ${queuePlotHeight}`} preserveAspectRatio="none"
          >
            <title id={`${baseId}-chart-title`}>Entidades en cola en la base y la alternativa</title>
            <desc id={`${baseId}-chart-description`}>
              Comparación escalonada de 0 a {horizonText} minutos con una escala de cola común.
              La base usa una línea continua y la alternativa usa una discontinua.
              El control de minutos permite leer ambas series en la tabla.
            </desc>
            {clinicPresentation && <>
              <defs>
                <linearGradient id={baseId + '-wash'} x2="0" y2="1">
                  <stop stopColor="currentColor" stopOpacity=".38" />
                  <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
                <clipPath id={baseId + '-elapsed'}><rect width={cursorX} height={queuePlotHeight} /></clipPath>
              </defs>
              <path d={baselineGraph.path + ` V ${queuePlotHeight} H 0 Z`} fill={`url(#${baseId}-wash)`}
                clipPath={`url(#${baseId}-elapsed)`} />
            </>}
            <path className="intervalo-replay__grid-lines" d={queueGridPath} />
            <line className="intervalo-replay__cursor" x1={cursorX} x2={cursorX} y1="1" y2={queuePlotHeight} />
            <QueueCurve graph={baselineGraph} reading={baselineReading} cutoff={baselineCutoff}
              lastPoint={baseline.points.at(-1)} minute={timeline.minute} alternative={false}
            />
            <QueueCurve graph={alternativeGraph} reading={alternativeReading} cutoff={alternativeCutoff}
              lastPoint={alternative.points.at(-1)} minute={timeline.minute} alternative
            />
          </svg>
          <div className="intervalo-replay__x-labels" aria-hidden="true">
            <span>0</span><span>{formatNumber(horizon / 4)}</span><span>{formatNumber(horizon / 2)}</span>
            <span>{formatNumber(horizon * 3 / 4)}</span><span>{formatNumber(horizon)} min</span>
          </div>
        </div>
        <figcaption>
          Los escalones muestran los cambios de cada cola y el eje horizontal mide minutos.
          {(baselineCutoff !== null || alternativeCutoff !== null) && ' La marca cuadrada indica el cierre del escenario más corto.'}
        </figcaption>
      </figure>
      <div className="intervalo-replay__controls queue-comparison__controls">
        <QueueCursorControls inputId={`${baseId}-minute`} label="Minuto de comparación"
          valueText={`Minuto ${minuteText} de ${horizonText}. Base ${formatReading(baselineReading)}. Alternativa ${formatReading(alternativeReading)}.`}
          timeline={timeline}
        />
        <dl className="intervalo-replay__reading">
          <div><dt>Minuto</dt><dd>{minuteText} <span>de {horizonText}</span></dd></div>
        </dl>
      </div>
      <div className="queue-first-wait">
        {firstWaiting === null ? (
          <p>No hubo espera en ninguna cola durante los horizontes observados.</p>
        ) : (
          <button type="button" className="button button--secondary" onClick={() => timeline.seekMinute(firstWaiting)}>
            Ir al inicio de la espera
          </button>
        )}
        {peak && <button type="button" className="button button--secondary" onClick={() => timeline.seekMinute(peak.minute)}>
          Ver cola máxima
        </button>}
      </div>
      <table className={clinicPresentation ? 'sr-only' : 'queue-comparison__readings'}>
        <caption className="sr-only">Lectura simultánea de las colas</caption>
        <thead><tr><th scope="col">Escenario</th><th scope="col">En cola</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row">{row.name} <span>{row.label}</span></th>
              <td>
                <strong>{formatReading(row.waiting)}</strong>
                {row.cutoff !== null && <small>Cierre en {exactMinute.format(row.cutoff)} min</small>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {clinicPresentation && <details className="queue-comparison__source">
        <summary>Ver cambios registrados</summary>
        <table>
          <caption className="sr-only">Cambios de la cola de Consulta</caption>
          <thead><tr><th scope="col">Serie</th><th scope="col">Minuto</th><th scope="col">En cola</th></tr></thead>
          <tbody>{rows.flatMap(({ key, name }) => (key === 'baseline' ? baseline.points : alternative.points).map(({ minute, waiting }) => (
            <tr key={`${key}:${minute}`}><td>{name}</td><td>{exactMinute.format(minute)}</td><td>{formatReading(waiting)}</td></tr>
          )))}</tbody>
        </table>
      </details>}
    </section>
  )
}
