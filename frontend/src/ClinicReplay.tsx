import { memo, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { capacityLabel } from './clinicDemo'
import type { ClinicCapacity, QueuePoint } from './clinicDemo'
import { formatNumber } from './simulation'
import {
  buildQueueGraph, exactMinute, firstQueuePeak, firstWaitingMinute, queueGridPath, queuePlotHeight,
  queuePlotWidth, useQueueTimeline, waitingAtMinute,
} from './queueTimeline'
import './queue-comparison.css'

const rowsPerPage = 40

type ClinicReplayProps = {
  capacity: ClinicCapacity
  points: readonly QueuePoint[]
  horizon: number
  scaleMaximum: number
  onMinuteChange?: (minute: number) => void
}

type QueueReplayProps = {
  points: readonly QueuePoint[]
  horizon: number
  heading: string
  subtitle: string
  label: string
  id: string
  scaleMaximum?: number
  entityLabel?: 'personas' | 'entidades'
  chartTitle?: string
  onMinuteChange?: (minute: number) => void
  showPeakJump?: boolean
}

type QueueJump = { index: number }

const QueueData = memo(function QueueData({ points, label, queueLabel, jump, activeJump, showClosingNote }: {
  points: readonly QueuePoint[]
  label: string
  queueLabel: string
  jump: QueueJump | null
  activeJump: boolean
  showClosingNote: boolean
}) {
  const [opened, setOpened] = useState(false)
  const [pagination, setPagination] = useState<{ page: number; jump: QueueJump | null } | null>(null)
  const dataPage = useRef<HTMLDivElement>(null)
  const jumpRow = useRef<HTMLTableRowElement>(null)
  const page = pagination?.jump === jump ? pagination.page : Math.floor((jump?.index ?? 0) / rowsPerPage)
  const lastPage = Math.max(0, Math.ceil(points.length / rowsPerPage) - 1)
  const visiblePage = Math.min(page, lastPage)
  const start = visiblePage * rowsPerPage
  const setPage = (page: number) => setPagination({ page, jump })

  useEffect(() => {
    const page = dataPage.current
    const row = jumpRow.current
    if (!opened || !jump || !page || !row) return
    const rowOffset = row.getBoundingClientRect().top - page.getBoundingClientRect().top
    page.scrollTop += rowOffset - (page.clientHeight - row.offsetHeight) / 2
  }, [jump, opened, visiblePage])

  return (
    <details className="intervalo-replay__data" onToggle={(event) => setOpened(event.currentTarget.open)}>
      <summary>Ver datos de la cola</summary>
      {opened && (
        <>
          {lastPage > 0 && (
            <nav className="intervalo-replay__pages" aria-label="Páginas de datos de la cola">
              <button type="button" className="button button--secondary" aria-disabled={visiblePage === 0}
                onClick={() => setPage(Math.max(0, visiblePage - 1))}
              >Anterior</button>
              <span aria-live="polite">{start + 1}–{Math.min(start + rowsPerPage, points.length)} de {points.length}</span>
              <button type="button" className="button button--secondary" aria-disabled={visiblePage === lastPage}
                onClick={() => setPage(Math.min(lastPage, visiblePage + 1))}
              >Siguiente</button>
            </nav>
          )}
          <div className={lastPage > 0 ? 'intervalo-replay__data-page' : undefined}
            ref={dataPage}
            role={lastPage > 0 ? 'region' : undefined}
            tabIndex={lastPage > 0 ? 0 : undefined}
            aria-label={lastPage > 0 ? 'Datos visibles de la cola' : undefined}
            key={visiblePage}
          >
            <table aria-label={`Cambios registrados con ${label}`}>
              <thead><tr><th scope="col">Minuto</th><th scope="col">{queueLabel}</th></tr></thead>
              <tbody>
                {points.slice(start, start + rowsPerPage).map((point, index) => (
                  <tr key={point.minute} ref={start + index === jump?.index ? jumpRow : undefined}
                    aria-current={activeJump && start + index === jump?.index ? 'time' : undefined}
                  >
                    <td>{exactMinute.format(point.minute)}</td><td>{formatNumber(point.waiting)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {showClosingNote && <p className="results-inspector__closing-note">El minuto de cierre conserva el último estado observado antes del límite.</p>}
        </>
      )}
    </details>
  )
})

export function QueueCursorControls({
  inputId, label, valueText, timeline,
}: {
  inputId: string
  label: string
  valueText: string
  timeline: ReturnType<typeof useQueueTimeline>
}) {
  return (
    <>
      <button className="intervalo-action intervalo-action--outline" type="button" onClick={timeline.togglePlayback}>
        {timeline.playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
        {timeline.playing ? 'Pausar recorrido' : 'Reproducir recorrido'}
      </button>
      <div className="intervalo-replay__slider">
        <label htmlFor={inputId}>{label}</label>
        <input id={inputId} type="range" min={0} max={timeline.timelineMax} step={1}
          value={timeline.tick} aria-valuetext={valueText}
          onChange={(event) => timeline.selectTick(event.currentTarget.valueAsNumber)}
        />
      </div>
    </>
  )
}

export function QueueReplay({
  points, horizon, heading, subtitle, label, id, scaleMaximum, entityLabel = 'entidades',
  chartTitle = `${heading}, ${label}`, onMinuteChange, showPeakJump = false,
}: QueueReplayProps) {
  const baseId = useId()
  const [jump, setJump] = useState<QueueJump | null>(null)
  const peakPoint = useMemo(() => firstQueuePeak(points, horizon), [points, horizon])
  const peak = peakPoint?.waiting ?? 0
  const maximum = Math.max(1, scaleMaximum ?? 0, peak)
  const graph = useMemo(() => buildQueueGraph(points, horizon, maximum), [points, horizon, maximum])
  const firstWaiting = useMemo(() => firstWaitingMinute(points, horizon), [points, horizon])
  const peakMinute = showPeakJump ? peakPoint?.minute ?? null : null
  const landmarks = useMemo(() => [firstWaiting, peakMinute], [firstWaiting, peakMinute])
  const timeline = useQueueTimeline(horizon, landmarks, onMinuteChange)
  const waiting = waitingAtMinute(points, timeline.minute)
  const cursorX = graph.x(timeline.minute)
  const queueLabel = entityLabel === 'personas' ? 'Personas en cola' : 'Entidades en cola'
  const minuteText = exactMinute.format(timeline.minute)
  const horizonText = exactMinute.format(horizon)
  const activeJump = jump !== null && points[jump.index]?.minute === timeline.minute

  function seekEvent(minute: number) {
    timeline.seekMinute(minute)
    if (showPeakJump) {
      const index = points.findIndex((point) => point.minute === minute)
      if (index >= 0) setJump({ index })
    }
  }

  return (
    <section className="intervalo-replay" id={id} aria-labelledby={`${baseId}-heading`} tabIndex={-1}>
      <header className="intervalo-replay__header">
        <div>
          <h2 id={`${baseId}-heading`}>{heading}</h2>
          <p>{subtitle}</p>
        </div>
        <span className="intervalo-replay__capacity">{label}</span>
      </header>
      <figure className="intervalo-replay__figure">
        <div className="intervalo-replay__plot">
          <div className="intervalo-replay__y-labels" aria-hidden="true">
            <span>{formatNumber(maximum)}</span>
            <span>{formatNumber(maximum / 2)}</span>
            <span>0</span>
          </div>
          <svg
            role="img"
            aria-labelledby={`${baseId}-chart-title ${baseId}-chart-description`}
            viewBox={`0 0 ${queuePlotWidth} ${queuePlotHeight}`}
            preserveAspectRatio="none"
          >
            <title id={`${baseId}-chart-title`}>{chartTitle}</title>
            <desc id={`${baseId}-chart-description`}>Gráfica escalonada de 0 a {horizonText} minutos. Máximo de {formatNumber(peak)} en cola. Debajo puedes recorrer la gráfica y consultar los datos registrados.</desc>
            <path className="intervalo-replay__grid-lines" d={queueGridPath} />
            <path className="intervalo-replay__area" d={`${graph.path} L ${queuePlotWidth} ${queuePlotHeight - 2} L 0 ${queuePlotHeight - 2} Z`} />
            <path className="intervalo-replay__step" d={graph.path} />
            <line className="intervalo-replay__cursor" x1={cursorX} x2={cursorX} y1="1" y2={queuePlotHeight} />
            <circle className="intervalo-replay__point" cx={cursorX} cy={graph.y(waiting)} r="3.5" />
          </svg>
          <div className="intervalo-replay__x-labels" aria-hidden="true">
            <span>0</span><span>{formatNumber(horizon / 4)}</span><span>{formatNumber(horizon / 2)}</span><span>{formatNumber(horizon * 3 / 4)}</span><span>{formatNumber(horizon)} min</span>
          </div>
        </div>
        <figcaption>Los escalones marcan cambios en la cantidad de {entityLabel} en cola.</figcaption>
      </figure>
      <div className="intervalo-replay__controls">
        <QueueCursorControls inputId={`${baseId}-minute`} label="Minuto simulado"
          valueText={`Minuto ${minuteText} de ${horizonText}. ${waiting} en cola.`} timeline={timeline}
        />
        <dl className="intervalo-replay__reading">
          <div><dt>Minuto</dt><dd>{minuteText} <span>de {horizonText}</span></dd></div>
          <div><dt>{queueLabel}</dt><dd>{formatNumber(waiting)}</dd></div>
        </dl>
      </div>
      <div className="queue-first-wait">
        {firstWaiting === null ? (
          <p>No hubo espera en esta cola durante el horizonte observado.</p>
        ) : (
          <button type="button" className="button button--secondary" onClick={() => seekEvent(firstWaiting)}>
            Ir al inicio de la espera
          </button>
        )}
        {peakMinute !== null && (
          <button type="button" className="button button--secondary" onClick={() => seekEvent(peakMinute)}>
            Ir al máximo de la cola
          </button>
        )}
      </div>
      {showPeakJump && (
        <p className="sr-only" role="status">
          {activeJump ? `Minuto ${minuteText}. ${waiting} en cola.` : ''}
        </p>
      )}
      <QueueData points={points} label={label} queueLabel={queueLabel} jump={jump}
        activeJump={activeJump} showClosingNote={showPeakJump}
      />
    </section>
  )
}

export function ClinicReplay({ capacity, points, horizon, scaleMaximum, onMinuteChange }: ClinicReplayProps) {
  const label = capacityLabel(capacity)
  return (
    <QueueReplay points={points} horizon={horizon} scaleMaximum={scaleMaximum} onMinuteChange={onMinuteChange}
      id="cola-consulta" heading="La cola de Consulta, minuto a minuto"
      subtitle="Personas esperando para entrar a Consulta durante esta ejecución."
      label={label} entityLabel="personas" chartTitle={`Cola de Consulta con ${label}`}
    />
  )
}
