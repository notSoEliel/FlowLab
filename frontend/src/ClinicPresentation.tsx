import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react'
import {
  clinicPath, presentationMoments, presentationPath, runClinicDemo,
} from './clinicDemo'
import type { ClinicCapacity, PresentationMoment } from './clinicDemo'
import { RouteLink } from './navigation'
import { QueueComparison } from './QueueComparison'
import { exactMinute, firstWaitingMinute, waitingAtMinute } from './queueTimeline'
import { formatNumber } from './simulation'
import type { ClinicRecords, ClinicSession } from './useClinicSession'
import './clinic-presentation.css'

const moments = {
  cola: { label: 'Cola', heading: '¿Por qué se forma la cola?' },
  cambio: { label: 'Cambio', heading: 'Un segundo consultorio.' },
  resultado: { label: 'Resultado', heading: '¿Qué cambió en dos horas?' },
}

export default function ClinicPresentation({ moment, capacity, clinic, navigate }: {
  moment: PresentationMoment
  capacity: ClinicCapacity
  clinic: ClinicSession
  navigate: (path: string, options?: { preserveFocus?: boolean }) => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [cursor, setCursor] = useState<number | null>(null)
  const [prediction, setPrediction] = useState<number | null>(null)
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)
  const baseline = clinic.records[1]
  const alternative = clinic.records[2]
  const complete = Boolean(baseline && alternative)
  const exit = clinicPath('/demo', capacity, '#comparacion')
  const index = presentationMoments.indexOf(moment)
  const next = presentationMoments[index + 1]
  const loadMissing = useEffectEvent(async (signal: AbortSignal) => {
    const results: ClinicRecords = { ...clinic.records }
    const missing = presentationCapacities.filter((value) => !results[value])
    try {
      await Promise.all(missing.map(async (value) => { results[value] = await runClinicDemo(value, signal) }))
      if (!signal.aborted) clinic.remember(results)
    } catch {
      if (!signal.aborted) setError(true)
    }
  })
  const leave = useEffectEvent(() => navigate(exit))

  useEffect(() => {
    if (complete) return
    const request = new AbortController()
    queueMicrotask(() => { if (!request.signal.aborted) void loadMissing(request.signal) })
    return () => request.abort()
  }, [complete, retry])

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      // Keep a choice that the presenter already focused before the next frame.
      if (document.activeElement?.closest('.clinic-presentation__reading')) return
      heading.current?.focus()
    })
    return () => cancelAnimationFrame(frame)
  }, [moment])

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open]')) return
      event.preventDefault()
      leave()
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [])

  const first = baseline ? firstWaitingMinute(baseline.queue.points, baseline.config.horizon_minutes) : null
  const minute = cursor ?? first ?? 0
  const queued = baseline ? waitingAtMinute(baseline.queue.points, minute) : null
  const arrival = baseline?.config.arrivals.interval
  const service = baseline?.config.stations.find((station) => station.id === 'consulta')?.service
  const move = (path: string) => navigate(path, { preserveFocus: true })

  return <section className="clinic-presentation" aria-labelledby="clinic-presentation-title">
    <header className="clinic-presentation__toolbar">
      <span className="wordmark"><span className="intervalo-mark" aria-hidden="true"><i /><i /><i /></span>FlowLab</span>
      <RouteLink href={exit} navigate={navigate} className="clinic-presentation__exit"><ArrowLeft size={17} aria-hidden="true" /> Salir de presentación</RouteLink>
      <nav aria-label="Momentos de la presentación">
        {presentationMoments.map((item, position) => <RouteLink key={item} href={presentationPath(item, capacity)} navigate={move}
          aria-current={item === moment ? 'step' : undefined}>{position + 1}. {moments[item].label}</RouteLink>)}
      </nav>
    </header>
    <div className="clinic-presentation__stage">
      <div className="clinic-presentation__text">
        <p className="clinic-presentation__context">Clínica ambulatoria ficticia</p>
        <h1 id="clinic-presentation-title" ref={heading} tabIndex={-1}>{moments[moment].heading}</h1>
        {!complete && (error ? <>
          <p role="alert">No se pudo completar la simulación de la clínica.</p>
          <button className="intervalo-action" type="button" onClick={() => { setError(false); setRetry((count) => count + 1) }}>Reintentar simulación</button>
        </> : <p role="status">Preparando las dos ejecuciones de SimPy…</p>)}
        {baseline && alternative && <div className="clinic-presentation__reading" key={moment}>
          {moment === 'cola' && <>
            <dl><div><dt>En espera con un recurso</dt><dd>{formatNumber(queued)} <small>{queued === 1 ? 'persona' : 'personas'}</small></dd></div>
              <div><dt>Minuto simulado</dt><dd>{exactMinute.format(minute)}</dd></div></dl>
            <p>{arrival?.kind === 'constant' && service?.kind === 'constant' &&
              <>Llega un paciente cada {formatNumber(arrival.minutes)} min y cada consulta dura {formatNumber(service.minutes)} min. </>}
              La primera espera empieza en el minuto {formatNumber(first)}.</p>
          </>}
          {moment === 'cambio' && <>
            <p>Mantenemos las mismas llegadas, los tiempos de servicio y la semilla. Solo cambia la capacidad.</p>
            <fieldset className="clinic-prediction">
              <legend>De {formatNumber(baseline.result.replications[0]?.admitted ?? null)} pacientes, ¿cuántos recibirán el alta en {formatNumber(baseline.config.horizon_minutes)} minutos?</legend>
              {[16, 18, 20].map((guess) => <button type="button" key={guess} aria-pressed={prediction === guess}
                onClick={() => setPrediction(prediction === guess ? null : guess)}>{guess}<span className="sr-only"> altas</span></button>)}
            </fieldset>
          </>}
          {moment === 'resultado' && <>
            <dl>
              <div><dt>Espera media de quienes salieron</dt><dd>{formatNumber(baseline.result.summary.mean_wait_minutes)} <span>→</span> {formatNumber(alternative.result.summary.mean_wait_minutes)} <small>min</small></dd></div>
              <div><dt>Pacientes dados de alta</dt><dd>{formatNumber(baseline.result.summary.completed_mean)} <span>→</span> {formatNumber(alternative.result.summary.completed_mean)}</dd></div>
            </dl>
            {prediction !== null && <p className="forecast">El público eligió {prediction} altas. SimPy registró {formatNumber(alternative.result.summary.completed_mean)}.</p>}
            <p>En este caso, {formatNumber(alternative.result.summary.pending_mean)} pacientes siguen en el sistema al cierre. SimPy simuló {formatNumber(baseline.config.horizon_minutes)} min con la semilla {baseline.config.seed}.</p>
          </>}
        </div>}
        <div className="clinic-presentation__next">
          {next ? <RouteLink className="intervalo-action" href={presentationPath(next, capacity)} navigate={move}>Ver {moments[next].label.toLowerCase()} <ArrowRight size={17} aria-hidden="true" /></RouteLink>
            : <RouteLink className="intervalo-action" href={exit} navigate={navigate}>Volver a la demo <ArrowUpRight size={17} aria-hidden="true" /></RouteLink>}
        </div>
      </div>
      {baseline && alternative && <QueueComparison id="presentacion-colas" startAtFirstWait clinicPresentation onMinuteChange={setCursor}
        baseline={{ label: '1 recurso', points: baseline.queue.points, horizon: baseline.config.horizon_minutes }}
        alternative={{ label: '2 recursos', points: alternative.queue.points, horizon: alternative.config.horizon_minutes }} />}
    </div>
  </section>
}

const presentationCapacities = [1, 2] as const
