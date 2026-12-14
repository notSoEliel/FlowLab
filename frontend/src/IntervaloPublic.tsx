import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowDownRight, ArrowUpRight, Check, Play } from 'lucide-react'
import { ClinicReplay } from './ClinicReplay'
import { GuideCases } from './GuideCases'
import { QueueComparison } from './QueueComparison'
import { capacityLabel, clinicCapacities, clinicCapacityAt, clinicPath, clinicStation, presentationMomentAt, presentationPath } from './clinicDemo'
import type { ClinicCapacity, ProcessExample } from './clinicDemo'
import { RouteLink } from './navigation'
import { exactMinute, waitingAtMinute } from './queueTimeline'
import { exampleModel, formatNumber } from './simulation'
import type { ClinicRecords, ClinicSession } from './useClinicSession'
import './intervalo-public.css'
import { MotionHero } from './MotionHero'
import { ModelWalkthrough } from './IndustryScene'
import { ProcessLab } from './ProcessLab'
import './movement-home.css'

type PublicPage = 'home' | 'demo' | 'about'
type Navigate = (path: string, options?: { replace?: boolean; preserveFocus?: boolean }) => void
type OpenDemoModel = (model: ProcessExample) => void
type ClinicControls = {
  capacity: ClinicCapacity
  selectCapacity: (capacity: ClinicCapacity) => void
  clinic: ClinicSession
}

const example = exampleModel()
const Showcase = lazy(() => import('./Showcase'))
const ClinicPresentation = lazy(() => import('./ClinicPresentation'))

function CapacityOptions({ capacity, onSelect }: {
  capacity: ClinicCapacity
  onSelect: (capacity: ClinicCapacity) => void
}) {
  return (
    <fieldset className="intervalo-capacity">
      <legend>Recursos en Consulta</legend>
      <div className="intervalo-demo-controls__options">
        {clinicCapacities.map((value) => (
          <label data-selected={value === capacity} key={value}>
            <input type="radio" name="intervalo-capacity" value={value} checked={value === capacity}
              onChange={() => onSelect(value)} />
            {capacityLabel(value)}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function Home({ navigate, capacity, selectCapacity, clinic, onOpenDemoModel }: ClinicControls & { navigate: Navigate; onOpenDemoModel: OpenDemoModel }) {
  const running = clinic.pending === capacity
  const failed = clinic.failed === capacity
  const measurement = clinic.records[capacity]?.result.summary
  return (
    <>
      <MotionHero navigate={navigate} />
      <ModelWalkthrough />
      <ProcessLab onOpenDemoModel={onOpenDemoModel} />
      <section className="movement-case" aria-labelledby="clinic-guide">
        <div className="movement-case__guide">
          <h2 id="clinic-guide">Sigue una cola minuto a minuto.</h2>
          <p>Esta demo guiada usa sus propios tiempos. Llega una persona cada seis minutos y cada consulta dura ocho. ¿Cuándo empieza la espera?</p>
          <ol aria-label="Flujo de la clínica"><li>Recepción</li><li>Consulta</li><li>Alta</li></ol>
          <div className="intervalo-actions">
            <RouteLink href={clinicPath('/demo', capacity)} navigate={navigate} className="intervalo-action">Probar el simulador <ArrowUpRight size={17} aria-hidden="true" /></RouteLink>
            <RouteLink href={presentationPath('cola', capacity)} navigate={navigate} className="intervalo-link">Ver caso en modo presentación <ArrowUpRight size={15} aria-hidden="true" /></RouteLink>
            <RouteLink href="/?sustentar=1" navigate={navigate} className="intervalo-link">Sustentación ampliada</RouteLink>
          </div>
        </div>
        <section className="intervalo-preview" aria-labelledby="intervalo-preview-title">
          <div className="intervalo-preview__heading">
            <h2 id="intervalo-preview-title">Prueba otra capacidad</h2>
            <p>Clínica ficticia · 120 min</p>
          </div>
          <div className="intervalo-preview__body">
            <form onSubmit={(event) => {
              event.preventDefault()
              if (!running) void clinic.simulate(capacity)
            }}>
              <CapacityOptions capacity={capacity} onSelect={(next) => {
                selectCapacity(next)
                if (!clinic.records[next]) void clinic.simulate(next)
              }} />
              <button type="submit" className="intervalo-link intervalo-preview__run" aria-disabled={running || undefined}>
                <Play size={14} aria-hidden="true" />
                {running ? 'Ejecutando simulación…' : failed ? 'Reintentar simulación' : 'Simular este turno'}
              </button>
            </form>
            <div className="intervalo-preview__result">
              <dl key={`${capacity}:${Boolean(measurement)}`} data-ready={Boolean(measurement)} aria-busy={running || undefined}>
                <div><dt>Espera promedio</dt><dd>{measurement?.mean_wait_minutes == null ? '—' : <>{formatNumber(measurement.mean_wait_minutes)} <span>min</span></>}</dd></div>
                <div><dt>Atenciones completadas</dt><dd>{measurement ? formatNumber(measurement.completed_mean) : '—'}</dd></div>
              </dl>
              <p role="status">{running ? `Simulando con ${capacityLabel(capacity)}…`
                : measurement ? (failed ? 'Resultado anterior de esta capacidad' : 'Calculado por SimPy') : 'Ejecuta el caso para ver sus resultados.'}</p>
            </div>
          </div>
          {failed && <p role="alert" className="intervalo-demo-controls__error">No se pudo ejecutar el caso. Vuelve a intentarlo con la misma capacidad.</p>}
        </section>
      </section>
      <section className="movement-ai" aria-labelledby="assist-title">
        <div>
          <h2 id="assist-title">Empieza con tus palabras.</h2>
          <p>Con una cuenta y la IA local activa, describe tu operación en el editor. Revisa el borrador antes de simular. Después puedes pedir ayuda para interpretar los resultados y decidir qué probar.</p>
          <RouteLink href="/modelo" navigate={navigate}>Crear un modelo <ArrowUpRight size={18} aria-hidden="true" /></RouteLink>
        </div>
        <blockquote>«Cada cuatro minutos llega un pedido. Prepararlo toma tres minutos y empacarlo toma seis. Hay dos personas en empaque. Simula dos horas».<cite>Ejemplo de descripción para la IA</cite></blockquote>
      </section>
    </>
  )
}

function About({ navigate, onOpenDemoModel }: { navigate: Navigate; onOpenDemoModel: OpenDemoModel }) {
  return (
    <section className="intervalo-article" aria-labelledby="intervalo-about-title">
      <header className="intervalo-article__header">
        <div>
          <h1 id="intervalo-about-title">De un proceso a una decisión.</h1>
          <p>Construye un proceso lineal. Prueba una alternativa y compara cuánto trabajo sale del sistema y cuánto queda pendiente.</p>
        </div>
      </header>
      <ol className="intervalo-method">
        <li>
          <h2>Configura</h2>
          <p>Define cada cuánto llega trabajo y cuánto tarda cada etapa. La capacidad indica cuántas unidades se atienden en paralelo.</p>
        </li>
        <li>
          <h2>Ejecuta</h2>
          <p>SimPy sigue cada llegada hasta el final del turno. Una unidad que aún no sale queda pendiente.</p>
        </li>
        <li>
          <h2>Compara</h2>
          <p>Cambia solo una variable. Contrasta la espera de quienes terminan, el ritmo de salida y la utilización de cada estación.</p>
        </li>
      </ol>
      <div className="intervalo-actions">
        <RouteLink href="/demo" navigate={navigate} className="intervalo-action">
          Probar el simulador <ArrowUpRight size={17} aria-hidden="true" />
        </RouteLink>
        <RouteLink href="/modelo" navigate={navigate} className="intervalo-link">Abrir el editor</RouteLink>
      </div>
      <ModelWalkthrough />
      <GuideCases onCopy={onOpenDemoModel} />
    </section>
  )
}

function DemoRail({ capacity, minute, waiting }: { capacity: ClinicCapacity; minute: number; waiting: number | null }) {
  return (
    <section className="intervalo-rail" aria-labelledby="intervalo-rail-title">
      <header>
        <h2 id="intervalo-rail-title">Atención ambulatoria</h2>
        <span>{waiting === null ? `${example.horizon} min` : `Minuto ${exactMinute.format(minute)} de ${example.horizon}`}</span>
      </header>
      <div className="intervalo-rail__route">
        <div className="intervalo-rail__track" aria-hidden="true" />
        <span className="intervalo-rail__end">Entrada</span>
        <ol aria-label="Estaciones en orden">
          {example.stations.map((station) => (
            <li key={station.id} className={station.id === clinicStation ? 'intervalo-rail__consultation' : undefined}>
              <span className="intervalo-rail__station" aria-hidden="true" />
              <strong>{station.name}</strong>
              <span>{station.service.time} min</span>
              {station.id === clinicStation && (
                <>
                  <small className="intervalo-rail__capacity" key={capacity}>{capacityLabel(capacity)}</small>
                  {waiting !== null && (
                    <>
                      <span className="intervalo-rail__queue" aria-hidden="true">
                        {Array.from({ length: Math.min(waiting, 5) }, (_, index) => <i key={index} />)}
                        {waiting > 5 && <b>+{waiting - 5}</b>}
                      </span>
                      <span className="intervalo-rail__count">{waiting} en espera</span>
                    </>
                  )}
                </>
              )}
            </li>
          ))}
        </ol>
        <span className="intervalo-rail__end">Salida</span>
      </div>
      <p>{waiting === null ? 'Recorrido de las estaciones.' : 'La cola de Consulta sigue el cursor de la simulación.'}</p>
    </section>
  )
}

const waitingDefinition = 'La espera promedio suma el tiempo en cola de todo el recorrido para cada atención completada.'

function Difference({ value, unit }: { value: number | null; unit: string }) {
  if (value === null) return <>Sin dato</>
  if (value === 0) return <>Sin cambio</>
  return <>{formatNumber(Math.abs(value))} {unit}{unit ? ' ' : ''}{value < 0 ? 'menos' : 'más'}</>
}

function DemoComparison({ records, capacity, onCopy, navigate }: { records: ClinicRecords; capacity: ClinicCapacity; onCopy: () => void; navigate: Navigate }) {
  const baselineRun = records[1]
  const alternativeRun = records[2]
  if (!baselineRun || !alternativeRun) return null
  const base = baselineRun.result.summary
  const alternative = alternativeRun.result.summary
  const waitDelta = base.mean_wait_minutes === null || alternative.mean_wait_minutes === null
    ? null : alternative.mean_wait_minutes - base.mean_wait_minutes

  return (
    <section className="intervalo-demo-comparison" id="comparacion" aria-labelledby="intervalo-comparison-title" tabIndex={-1}>
      <div className="intervalo-demo-comparison__intro">
        <h2 id="intervalo-comparison-title">Lo que cambia con dos recursos</h2>
        <p><strong>Consulta pasó de 1 a 2 recursos.</strong> Las llegadas y los tiempos de servicio siguen iguales. Las dos ejecuciones duran {example.horizon} minutos.</p>
        <RouteLink href={presentationPath('cola', capacity)} navigate={navigate} className="intervalo-link intervalo-presentation-link">Modo presentación <ArrowUpRight size={16} aria-hidden="true" /></RouteLink>

      </div>
      <div className="intervalo-demo-comparison__findings">
        <table>
          <caption className="sr-only">Comparación de capacidades en Consulta</caption>
          <thead>
            <tr><th scope="col">Medición</th><th scope="col">1 recurso</th><th scope="col">2 recursos</th><th scope="col">Diferencia</th></tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Espera promedio</th>
              <td>{base.mean_wait_minutes === null ? 'Sin dato' : `${formatNumber(base.mean_wait_minutes)} min`}</td>
              <td>{alternative.mean_wait_minutes === null ? 'Sin dato' : `${formatNumber(alternative.mean_wait_minutes)} min`}</td>
              <td><Difference value={waitDelta} unit="min" /></td>
            </tr>
            <tr>
              <th scope="row">Atenciones completadas</th>
              <td>{formatNumber(base.completed_mean)}</td>
              <td>{formatNumber(alternative.completed_mean)}</td>
              <td><Difference value={alternative.completed_mean - base.completed_mean} unit="" /></td>
            </tr>
          </tbody>
        </table>
        <p>{waitingDefinition} Son resultados descriptivos del caso de la clínica.</p>
      </div>
      <QueueComparison
        baseline={{ label: '1 recurso', points: baselineRun.queue.points, horizon: baselineRun.config.horizon_minutes }}
        alternative={{ label: '2 recursos', points: alternativeRun.queue.points, horizon: alternativeRun.config.horizon_minutes }}
      />
      <div className="intervalo-demo-comparison__copy">
        <button className="intervalo-action intervalo-action--outline" type="button" onClick={onCopy} aria-describedby="intervalo-copy-capacity">
          Abrir esta configuración en el editor <ArrowUpRight size={16} aria-hidden="true" />
        </button>
        <p id="intervalo-copy-capacity">Copia con {capacityLabel(capacity)} en Consulta.</p>
      </div>
    </section>
  )
}

function DemoProgress({ records }: { records: ClinicRecords }) {
  const both = Boolean(records[1] && records[2])
  const first = Boolean(records[1] || records[2])
  const steps = [
    { label: 'Simula una capacidad', complete: first, current: !first },
    { label: 'Prueba la otra', complete: both, current: first && !both },
    { label: 'Compara los resultados', complete: false, current: both },
  ]
  return (
    <ol className="intervalo-steps" aria-label="Pasos de la demo">
      {steps.map(({ label, complete, current }, index) => (
        <li key={label} aria-current={current ? 'step' : undefined}>
          <span aria-hidden="true">{complete ? <Check size={15} /> : index + 1}</span>
          {label}{complete && <span className="sr-only">, completado</span>}
        </li>
      ))}
    </ol>
  )
}

function Demo({ navigate, onOpenDemoModel, capacity, selectCapacity, clinic }: ClinicControls & {
  navigate: Navigate
  onOpenDemoModel: OpenDemoModel
}) {
  const { records, pending, failed } = clinic
  const focusComparison = useRef(false)
  const comparisonLink = useRef<HTMLAnchorElement>(null)
  const [queueCursor, setQueueCursor] = useState({ capacity, minute: 0 })
  const running = pending === capacity
  const error = failed === capacity
  const result = records[capacity]
  const queueMinute = queueCursor.capacity === capacity ? queueCursor.minute : 0
  const waiting = result && !running ? waitingAtMinute(result.queue.points, queueMinute) : null
  const measurement = running ? undefined : result?.result.summary
  const missingCapacity = records[1] ? 2 : 1
  const hasRun = Boolean(records[1] || records[2])
  const hasComparison = Boolean(records[1] && records[2])
  // Keep the vertical scale the same when you switch scenarios. The known zero queue still has a visible axis.
  const observedMaximum = Math.max(0, ...clinicCapacities.map((value) =>
    records[value]?.result.replications[0]?.stations.find(({ id }) => id === clinicStation)?.max_queue_length ?? 0))
  const scaleMaximum = Math.max(2, Math.ceil(observedMaximum / 2) * 2)

  useEffect(() => {
    if (!hasComparison || !focusComparison.current) return
    focusComparison.current = false
    comparisonLink.current?.focus({ preventScroll: true })
  }, [hasComparison])

  function simulate(next: ClinicCapacity, guided = false) {
    if (running) return
    selectCapacity(next)
    focusComparison.current = guided
    void clinic.simulate(next)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    simulate(capacity)
  }

  const feedback = running ? `Simulando con ${capacityLabel(capacity)}…`
    : result && !error ? `Simulación completada con ${capacityLabel(capacity)}.` : ''
  function copySelected() {
    if (result) onOpenDemoModel({ config: result.config, name: 'Atención ambulatoria · copia de la demo', stationId: clinicStation })
  }

  return (
    <section className="intervalo-article" aria-labelledby="intervalo-demo-title">
      <header className="intervalo-article__header">
        <div>
          <h1 id="intervalo-demo-title">Prueba otra capacidad.</h1>
          <p>¿Cuánta espera puede evitar un recurso adicional? Simula el mismo recorrido con dos capacidades en Consulta.</p>
        </div>
        <RouteLink href={clinicPath('/', capacity)} navigate={navigate} className="intervalo-link">Volver a la portada</RouteLink>
      </header>
      <DemoProgress records={records} />
      <div className="intervalo-demo-grid">
        <DemoRail capacity={capacity} minute={queueMinute} waiting={waiting} />
        <div className="intervalo-demo-controls">
          <form onSubmit={submit}>
            <CapacityOptions capacity={capacity} onSelect={(next) => {
              focusComparison.current = false
              selectCapacity(next)
            }} />
            <button type="submit" className="intervalo-action intervalo-run" aria-disabled={running || undefined}>
              {running ? 'Ejecutando simulación…' : error ? 'Reintentar simulación' : 'Ejecutar simulación'}
              <Play aria-hidden="true" size={15} fill="currentColor" />
            </button>
          </form>
          <p className="intervalo-demo-controls__feedback" role="status">{feedback}</p>
          {error && (
            <p className="intervalo-demo-controls__error" role="alert">El motor no pudo completar la simulación. Vuelve a intentarlo con la misma capacidad.</p>
          )}
          <div className="intervalo-demo-controls__result" aria-busy={running || undefined}>
            {measurement ? (
              <>
                <p>{error ? 'Resultado anterior de esta capacidad' : 'Calculado por SimPy'}</p>
                <dl>
                  <div>
                    <dt>Espera promedio</dt>
                    <dd>{measurement.mean_wait_minutes === null ? 'Sin dato' : <>{formatNumber(measurement.mean_wait_minutes)} <span>min</span></>}</dd>
                  </div>
                  <div>
                    <dt>Atenciones completadas</dt>
                    <dd>{formatNumber(measurement.completed_mean)}</dd>
                  </div>
                </dl>
                <RouteLink href={clinicPath('/demo', capacity, '#cola-consulta')} navigate={navigate} className="intervalo-link">Ver la cola <ArrowDownRight size={15} aria-hidden="true" /></RouteLink>
              </>
            ) : (
              <p>{running ? 'Calculando la espera y las atenciones completadas.' : 'Ejecuta el modelo para ver sus indicadores.'}</p>
            )}
          </div>
          {hasRun && (
            <div className="intervalo-guidance">
              {hasComparison
                ? <RouteLink ref={comparisonLink} href={clinicPath('/demo', capacity, '#comparacion')} navigate={navigate} className="intervalo-action intervalo-action--outline">Ver comparación <ArrowDownRight size={16} aria-hidden="true" /></RouteLink>
                : <button className="intervalo-action intervalo-action--outline" type="button" aria-disabled={running || undefined} onClick={() => simulate(missingCapacity, true)}>
                  {running ? 'Simulando la otra capacidad…' : `Simular con ${capacityLabel(missingCapacity)}`} <ArrowUpRight size={16} aria-hidden="true" />
                </button>}
            </div>
          )}
        </div>
      </div>
      {result && !running && <ClinicReplay
        key={capacity}
        capacity={capacity}
        points={result.queue.points}
        horizon={result.config.horizon_minutes}
        scaleMaximum={scaleMaximum}
        onMinuteChange={(minute) => setQueueCursor((previous) => previous.capacity === capacity && previous.minute === minute
          ? previous : { capacity, minute })}
      />}
      <DemoComparison records={records} capacity={capacity} onCopy={copySelected} navigate={navigate} />
      {!hasComparison && <div className="intervalo-demo-next">
        {result && !running
          ? <button className="intervalo-action intervalo-action--outline" type="button" onClick={copySelected}>
            Abrir esta configuración en el editor <ArrowUpRight size={16} aria-hidden="true" />
          </button>
          : <RouteLink href="/modelo" navigate={navigate} className="intervalo-link">Abrir el editor <ArrowUpRight size={16} aria-hidden="true" /></RouteLink>}
        <p>En el editor puedes cambiar el proceso y probar otros escenarios.</p>
      </div>}
    </section>
  )
}

export function IntervaloPublic({ page, navigate, search, hash, clinic, onOpenDemoModel }: {
  page: PublicPage
  navigate: Navigate
  search: string
  hash: string
  clinic: ClinicSession
  onOpenDemoModel: OpenDemoModel
}) {
  const capacity = clinicCapacityAt(search)
  const stage = page === 'home' ? new URLSearchParams(search).get('sustentar') : null
  const presentation = page === 'demo' ? presentationMomentAt(search) : undefined
  if (stage === '1' || stage === '2' || stage === '3') {
    return <main id="contenido" className="intervalo-public" tabIndex={-1}>
      <Suspense fallback={<p role="status">Abriendo sustentación…</p>}>
        <Showcase key={stage} stage={stage} navigate={navigate} clinic={clinic} />
      </Suspense>
    </main>
  }
  function selectCapacity(next: ClinicCapacity) {
    if (next === capacity) return
    clinic.cancel()
    navigate(clinicPath(page === 'demo' ? '/demo' : '/', next, hash), { replace: true, preserveFocus: true })
  }

  return (
    <main id="contenido" className={page === 'home' ? 'intervalo-public movimiento-home' : 'intervalo-public'} tabIndex={-1}>
      {page === 'home' && <Home onOpenDemoModel={onOpenDemoModel} navigate={navigate} capacity={capacity} selectCapacity={selectCapacity} clinic={clinic} />}
      {page === 'demo' && (presentation ? (
        <Suspense fallback={<p role="status" className="intervalo-article">Cargando presentación…</p>}>
          <ClinicPresentation moment={presentation} capacity={capacity} clinic={clinic} navigate={navigate} />
        </Suspense>
      ) : <Demo navigate={navigate} capacity={capacity} selectCapacity={selectCapacity} clinic={clinic} onOpenDemoModel={onOpenDemoModel} />)}
      {page === 'about' && <About navigate={navigate} onOpenDemoModel={onOpenDemoModel} />}
    </main>
  )
}
