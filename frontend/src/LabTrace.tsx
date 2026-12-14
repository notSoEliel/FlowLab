import { useEffect, useMemo, useState } from 'react'
import { Pause, Play, Box, Package, Files, UserRound, HeartPulse } from 'lucide-react'
import type { QueuePoint } from './clinicDemo'
import { buildQueueGraph, queueGridPath, queuePlotHeight, queuePlotWidth, waitingAtMinute } from './queueTimeline'
import type { Sector } from './processExamples'
import './lab-trace.css'

type LabTraceProps = {
  sector: Sector
  base: QueuePoint[]
  selected: QueuePoint[]
  horizon: number
  station: string
  capacity: number
}

export function LabTrace(props: LabTraceProps) {
  // Restart the clock when the inspected series changes.
  return <TracePlayer key={JSON.stringify([props.station, props.capacity, props.horizon])} {...props} />
}

function TracePlayer({ sector, base, selected, horizon, station, capacity }: LabTraceProps) {
  const [{ minute, playing }, setClock] = useState({ minute: 0, playing: false })
  const compare = capacity > 1
  const { maximum, original, alternative } = useMemo(() => {
    const series = compare ? [...base, ...selected] : base
    const maximum = Math.max(1, ...series.map((point) => point.waiting))
    return {
      maximum,
      original: buildQueueGraph(base, horizon, maximum),
      alternative: compare ? buildQueueGraph(selected, horizon, maximum) : null,
    }
  }, [base, compare, horizon, selected])

  const initialCount = waitingAtMinute(base, minute)
  const selectedCount = waitingAtMinute(selected, minute)
  const Icon = {
    Manufactura: Box,
    Logística: Package,
    Administración: Files,
    Servicios: UserRound,
    Salud: HeartPulse,
  }[sector.name]
  const resource = sector.stations[1]
  const reading =
    `Minuto ${minute} de ${horizon}. Con un puesto en ${resource}, ${initialCount} en espera.` +
    (compare ? ` Con ${capacity} puestos en ${resource}, ${selectedCount} en espera.` : '')

  // All laboratory traces use integer event times. Advance in equal simulated
  // minutes, including intervals without a change in queue length.
  useEffect(() => {
    if (!playing) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const pause = () => setClock((previous) => ({ ...previous, playing: false }))
    const timer = window.setInterval(
      () => {
        setClock((previous) => {
          if (!previous.playing) return previous
          const next = Math.min(previous.minute + 1, horizon)
          return { minute: next, playing: next < horizon }
        })
      },
      reduced.matches ? 400 : 75,
    )
    reduced.addEventListener('change', pause)
    document.addEventListener('visibilitychange', pause)
    return () => {
      clearInterval(timer)
      reduced.removeEventListener('change', pause)
      document.removeEventListener('visibilitychange', pause)
    }
  }, [playing, horizon])

  function toggle() {
    setClock({ minute: minute === horizon ? 0 : minute, playing: !playing })
  }

  return (
    <figure className="lab-trace">
      <figcaption>
        Cola de {station} · puestos en {resource}
      </figcaption>
      <div className="lab-trace__keys">
        <span>
          1 puesto <strong>{initialCount}</strong>
        </span>
        {compare && (
          <span>
            {capacity} puestos <strong>{selectedCount}</strong>
          </span>
        )}
      </div>
      <div className="lab-trace__plot">
        <span aria-hidden="true">{maximum}</span>
        <span aria-hidden="true">0</span>
        <svg
          viewBox={`0 0 ${queuePlotWidth} ${queuePlotHeight}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          onPointerDown={(event) => {
            const { left, width } = event.currentTarget.getBoundingClientRect()
            const position = Math.max(0, Math.min(1, (event.clientX - left) / width))
            setClock({ minute: Math.round(position * horizon), playing: false })
          }}
        >
          <path d={queueGridPath} className="lab-trace__grid" />
          {alternative && <path d={alternative.path} className="lab-trace__alternate" />}
          <path d={original.path} className={compare ? 'lab-trace__reference' : undefined} />
          <line x1={original.x(minute)} x2={original.x(minute)} y1="0" y2={queuePlotHeight} />
        </svg>
        <input
          aria-label={`Minuto simulado en ${station}`}
          type="range"
          min={0}
          max={horizon}
          step={1}
          value={minute}
          aria-valuetext={reading}
          onChange={(event) => {
            setClock({ minute: event.currentTarget.valueAsNumber, playing: false })
          }}
        />
      </div>
      <div className="lab-trace__axis" aria-hidden="true">
        <span>0</span>
        <span>{horizon / 2}</span>
        <span>{horizon} min</span>
      </div>
      <div className="lab-waiting" aria-hidden="true">
        {Array.from({ length: Math.min(selectedCount, 10) }, (_, i) => (
          <Icon size={18} key={i} />
        ))}
        {selectedCount > 10 && <span>+{selectedCount - 10}</span>}
        {selectedCount === 0 && <span>Sin cola</span>}
      </div>
      <div className="lab-trace__controls">
        <button type="button" onClick={toggle}>
          {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
          {playing ? 'Pausar' : minute === horizon ? 'Repetir' : 'Reproducir'}
        </button>
        <span>
          {minute} / {horizon} min
        </span>
      </div>
    </figure>
  )
}
