import { useEffect, useId, useMemo, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { capacityLabel } from './clinicDemo'
import type { ClinicCapacity, QueuePoint } from './clinicDemo'
import { formatNumber } from './simulation'

const width = 600
const height = 180
const playbackTickMs = 75

type ReplayProps = {
  capacity: ClinicCapacity
  points: QueuePoint[]
  horizon: number
  scaleMaximum: number
}

function currentWaiting(points: QueuePoint[], minute: number) {
  return points.findLast((point) => point.minute <= minute)?.waiting ?? 0
}

function graphOf(points: QueuePoint[], horizon: number, maximum: number) {
  const x = (minute: number) => width * minute / horizon
  // The small inset leaves room for the queue line when the value is exactly zero or maximum.
  const y = (waiting: number) => height - 2 - (height - 4) * waiting / maximum
  const path = points.map(({ minute, waiting }, index) =>
    index === 0 ? `M ${x(minute)} ${y(waiting)}` : `H ${x(minute)} V ${y(waiting)}`,
  ).join(' ')
  return {
    x,
    y,
    path,
    fillPath: `${path} L ${width} ${height - 2} L 0 ${height - 2} Z`,
    peak: Math.max(...points.map(({ waiting }) => waiting)),
  }
}

export function ClinicReplay({ capacity, points, horizon, scaleMaximum }: ReplayProps) {
  const baseId = useId()
  const [cursor, setCursor] = useState({ minute: 0, playing: false })
  const { minute, playing } = cursor
  const graph = useMemo(() => graphOf(points, horizon, scaleMaximum), [points, horizon, scaleMaximum])
  const waiting = currentWaiting(points, minute)
  const cursorX = graph.x(minute)
  const label = capacityLabel(capacity)
  const timelineMax = Math.ceil(horizon)

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      setCursor((previous) => {
        if (!previous.playing) return previous
        const nextMinute = Math.min(horizon, previous.minute + 1)
        return { minute: nextMinute, playing: nextMinute < horizon }
      })
    }, playbackTickMs)
    return () => window.clearInterval(timer)
  }, [horizon, playing])

  function togglePlayback() {
    setCursor((previous) => ({
      minute: !previous.playing && previous.minute >= horizon ? 0 : previous.minute,
      playing: !previous.playing,
    }))
  }

  return (
    <section className="intervalo-replay" id="cola-consulta" aria-labelledby={`${baseId}-heading`} tabIndex={-1}>
      <header className="intervalo-replay__header">
        <div>
          <h2 id={`${baseId}-heading`}>La cola de Consulta, minuto a minuto</h2>
          <p>Personas esperando para entrar a Consulta durante esta ejecución.</p>
        </div>
        <span className="intervalo-replay__capacity">{label}</span>
      </header>
      <figure className="intervalo-replay__figure">
        <div className="intervalo-replay__plot">
          <div className="intervalo-replay__y-labels" aria-hidden="true">
            <span>{scaleMaximum}</span>
            <span>{scaleMaximum / 2}</span>
            <span>0</span>
          </div>
          <svg
            role="img"
            aria-labelledby={`${baseId}-chart-title ${baseId}-chart-description`}
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
          >
            <title id={`${baseId}-chart-title`}>Cola de Consulta con {label}</title>
            <desc id={`${baseId}-chart-description`}>Gráfica escalonada de 0 a {horizon} minutos. La fila llegó a {graph.peak} personas. Debajo puedes recorrer la gráfica y consultar los datos registrados.</desc>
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
        <figcaption>Los escalones marcan cambios en la cantidad de personas en cola.</figcaption>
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
            value={Math.ceil(minute)}
            aria-valuetext={`Minuto ${formatNumber(minute)} de ${formatNumber(horizon)}. ${waiting} en cola.`}
            onChange={(event) => setCursor({ minute: Math.min(horizon, event.currentTarget.valueAsNumber), playing: false })}
          />
        </div>
        <dl className="intervalo-replay__reading">
          <div><dt>Minuto</dt><dd>{formatNumber(minute)} <span>de {formatNumber(horizon)}</span></dd></div>
          <div><dt>Personas en cola</dt><dd>{formatNumber(waiting)}</dd></div>
        </dl>
      </div>
      <details className="intervalo-replay__data">
        <summary>Ver datos de la cola</summary>
        <table aria-label={`Cambios registrados con ${label}`}>
          <thead><tr><th scope="col">Minuto</th><th scope="col">Personas en cola</th></tr></thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.minute}><td>{formatNumber(point.minute)}</td><td>{formatNumber(point.waiting)}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  )
}
