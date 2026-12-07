import { memo, useEffect, useId, useMemo, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { capacityLabel } from './clinicDemo'
import type { ClinicCapacity, QueuePoint } from './clinicDemo'
import { formatNumber } from './simulation'

const width = 600
const height = 180
const playbackTickMs = 75
const timelineSteps = [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 5, 10, 30, 60]
const rowsPerPage = 40
const exactMinute = new Intl.NumberFormat('es-PA', { maximumFractionDigits: 20 })

type ClinicReplayProps = {
  capacity: ClinicCapacity
  points: readonly QueuePoint[]
  horizon: number
  scaleMaximum: number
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
}

function currentWaiting(points: readonly QueuePoint[], minute: number) {
  let left = 0
  let right = points.length
  while (left < right) {
    const middle = Math.floor((left + right) / 2)
    const point = points[middle]
    if (point && point.minute <= minute) left = middle + 1
    else right = middle
  }
  return points[left - 1]?.waiting ?? 0
}

function graphOf(points: readonly QueuePoint[], horizon: number, maximum: number) {
  const x = (minute: number) => width * minute / horizon
  // The small inset leaves room for the queue line when the value is exactly zero or maximum.
  const y = (waiting: number) => height - 2 - (height - 4) * waiting / maximum
  const path = points.map(({ minute, waiting }, index) =>
    index === 0
      ? `M ${x(minute).toFixed(3)} ${y(waiting).toFixed(3)}`
      : `H ${x(minute).toFixed(3)} V ${y(waiting).toFixed(3)}`,
  ).join(' ')
  return {
    x,
    y,
    path,
    fillPath: `${path} L ${width} ${height - 2} L 0 ${height - 2} Z`,
  }
}

const QueueData = memo(function QueueData({ points, label, queueLabel }: {
  points: readonly QueuePoint[]
  label: string
  queueLabel: string
}) {
  const [opened, setOpened] = useState(false)
  const [page, setPage] = useState(0)
  const lastPage = Math.max(0, Math.ceil(points.length / rowsPerPage) - 1)
  const visiblePage = Math.min(page, lastPage)
  const start = visiblePage * rowsPerPage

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
            role={lastPage > 0 ? 'region' : undefined}
            tabIndex={lastPage > 0 ? 0 : undefined}
            aria-label={lastPage > 0 ? 'Datos visibles de la cola' : undefined}
            key={visiblePage}
          >
            <table aria-label={`Cambios registrados con ${label}`}>
              <thead><tr><th scope="col">Minuto</th><th scope="col">{queueLabel}</th></tr></thead>
              <tbody>
                {points.slice(start, start + rowsPerPage).map((point) => (
                  <tr key={point.minute}><td>{exactMinute.format(point.minute)}</td><td>{formatNumber(point.waiting)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </details>
  )
})

export function QueueReplay({
  points, horizon, heading, subtitle, label, id, scaleMaximum, entityLabel = 'entidades',
  chartTitle = `${heading}, ${label}`,
}: QueueReplayProps) {
  const baseId = useId()
  const [cursor, setCursor] = useState({ tick: 0, playing: false })
  const { playing } = cursor
  const peak = useMemo(() => points.reduce((maximum, point) => Math.max(maximum, point.waiting), 0), [points])
  const maximum = Math.max(1, scaleMaximum ?? 0, peak)
  const graph = useMemo(() => graphOf(points, horizon, maximum), [points, horizon, maximum])
  const tickMinutes = timelineSteps.find((size) => horizon / size <= 200) ?? 60
  const timelineMax = Math.ceil(horizon / tickMinutes)
  const tick = Math.min(cursor.tick, timelineMax)
  const minute = tick === timelineMax ? horizon : Math.min(horizon, Number((tick * tickMinutes).toFixed(3)))
  const waiting = currentWaiting(points, minute)
  const cursorX = graph.x(minute)
  const queueLabel = entityLabel === 'personas' ? 'Personas en cola' : 'Entidades en cola'
  const minuteText = exactMinute.format(minute)
  const horizonText = exactMinute.format(horizon)

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      setCursor((previous) => {
        if (!previous.playing) return previous
        const nextTick = Math.min(timelineMax, previous.tick + 1)
        return { tick: nextTick, playing: nextTick < timelineMax }
      })
    }, playbackTickMs)
    return () => window.clearInterval(timer)
  }, [timelineMax, playing])

  function togglePlayback() {
    setCursor((previous) => ({
      tick: !previous.playing && previous.tick >= timelineMax ? 0 : previous.tick,
      playing: !previous.playing,
    }))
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
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
          >
            <title id={`${baseId}-chart-title`}>{chartTitle}</title>
            <desc id={`${baseId}-chart-description`}>Gráfica escalonada de 0 a {horizonText} minutos. Máximo de {formatNumber(peak)} en cola. Debajo puedes recorrer la gráfica y consultar los datos registrados.</desc>
            <path className="intervalo-replay__grid-lines" d={`M 0 2 H ${width} M 0 ${height / 2} H ${width} M 0 ${height - 2} H ${width} M ${width / 4} 0 V ${height} M ${width / 2} 0 V ${height} M ${width * 3 / 4} 0 V ${height}`} />
            <path className="intervalo-replay__area" d={graph.fillPath} />
            <path className="intervalo-replay__step" d={graph.path} />
            <line className="intervalo-replay__cursor" x1={cursorX} x2={cursorX} y1="1" y2={height} />
            <circle className="intervalo-replay__point" cx={cursorX} cy={graph.y(waiting)} r="3.5" />
          </svg>
          <div className="intervalo-replay__x-labels" aria-hidden="true">
            <span>0</span><span>{formatNumber(horizon / 4)}</span><span>{formatNumber(horizon / 2)}</span><span>{formatNumber(horizon * 3 / 4)}</span><span>{formatNumber(horizon)} min</span>
          </div>
        </div>
        <figcaption>Los escalones marcan cambios en la cantidad de {entityLabel} en cola.</figcaption>
      </figure>
      <div className="intervalo-replay__controls">
        <button className="intervalo-action intervalo-action--outline" type="button" onClick={togglePlayback}>
          {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
          {playing ? 'Pausar recorrido' : 'Reproducir recorrido'}
        </button>
        <div className="intervalo-replay__slider">
          <label htmlFor={`${baseId}-minute`}>Minuto simulado</label>
          <input
            id={`${baseId}-minute`}
            type="range"
            min={0}
            max={timelineMax}
            step={1}
            value={tick}
            aria-valuetext={`Minuto ${minuteText} de ${horizonText}. ${waiting} en cola.`}
            onChange={(event) => setCursor({ tick: event.currentTarget.valueAsNumber, playing: false })}
          />
        </div>
        <dl className="intervalo-replay__reading">
          <div><dt>Minuto</dt><dd>{minuteText} <span>de {horizonText}</span></dd></div>
          <div><dt>{queueLabel}</dt><dd>{formatNumber(waiting)}</dd></div>
        </dl>
      </div>
      <QueueData points={points} label={label} queueLabel={queueLabel} />
    </section>
  )
}

export function ClinicReplay({ capacity, points, horizon, scaleMaximum }: ClinicReplayProps) {
  const label = capacityLabel(capacity)
  return (
    <QueueReplay points={points} horizon={horizon} scaleMaximum={scaleMaximum}
      id="cola-consulta" heading="La cola de Consulta, minuto a minuto"
      subtitle="Personas esperando para entrar a Consulta durante esta ejecución."
      label={label} entityLabel="personas" chartTitle={`Cola de Consulta con ${label}`}
    />
  )
}
