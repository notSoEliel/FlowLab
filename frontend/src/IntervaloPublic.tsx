import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowDownRight, ArrowUpRight, Check, Play } from 'lucide-react'
import { ClinicReplay } from './ClinicReplay'
import { capacityLabel, clinicCapacities, clinicStation, runClinicDemo } from './clinicDemo'
import type { ClinicCapacity, ClinicDemo } from './clinicDemo'
import { RouteLink } from './navigation'
import { exampleModel, formatNumber } from './simulation'
import type { SimulationRequest } from './simulation'
import './intervalo-public.css'

type PublicPage = 'home' | 'demo' | 'about'
type Navigate = (path: string) => void
type DemoResults = Partial<Record<ClinicCapacity, ClinicDemo>>
type OpenDemoModel = (config: SimulationRequest) => void
type DemoPhase = 'ready' | 'running' | 'complete' | 'error'

const example = exampleModel()
const verifiedWaitingMinutes: Record<ClinicCapacity, number> = { 1: 13, 2: 0 }

function Home({ navigate }: { navigate: Navigate }) {
  return (
    <>
      <section className="intervalo-hero" aria-labelledby="intervalo-title">
        <div>
          <h1 id="intervalo-title">Una ventanilla puede cambiar toda la espera.</h1>
          <p className="intervalo-hero__intro">Prueba dos capacidades en una clínica ficticia. Sigue la cola minuto a minuto y compara lo que cambia.</p>
          <div className="intervalo-actions">
            <RouteLink href="/demo" navigate={navigate} className="intervalo-action">
              Probar el simulador <ArrowUpRight size={17} aria-hidden="true" />
            </RouteLink>
            <RouteLink href="/modelo" navigate={navigate} className="intervalo-link">Abrir el editor</RouteLink>
          </div>
        </div>
        <figure className="intervalo-hero__art">
          <img
            src="/images/intervalo-1280.jpg"
            srcSet="/images/intervalo-760.jpg 760w, /images/intervalo-1280.jpg 1280w"
            sizes="(max-width: 46rem) 92vw, (max-width: 92rem) 50vw, 43rem"
            width={1280}
            height={853}
            fetchPriority="high"
            alt="Tres estaciones azules conectadas por una guía, con esferas que esperan frente a la estación central."
          />
          <figcaption>Ilustración del flujo de atención</figcaption>
        </figure>
      </section>
      <section className="intervalo-case" aria-labelledby="intervalo-case-title">
        <div className="intervalo-case__heading">
          <h2 id="intervalo-case-title">Una consulta, dos capacidades.</h2>
          <p>Clínica ficticia. Horizonte de 120 min, con llegadas cada 6 min.</p>
        </div>
        <dl className="intervalo-case__readings">
          {clinicCapacities.map((capacity) => (
            <div className="intervalo-case__reading" key={capacity}>
              <dt>Espera con {capacityLabel(capacity)}</dt>
              <dd>{verifiedWaitingMinutes[capacity]} <span>min</span></dd>
            </div>
          ))}
        </dl>
        <RouteLink href="/demo" navigate={navigate} className="intervalo-link">
          Recorrer el caso <ArrowUpRight size={15} aria-hidden="true" />
        </RouteLink>
        <p className="intervalo-case__note">Valores de referencia verificados con SimPy para este caso.</p>
      </section>
    </>
  )
}

function About({ navigate }: { navigate: Navigate }) {
  return (
    <section className="intervalo-article" aria-labelledby="intervalo-about-title">
      <header className="intervalo-article__header">
        <div>
          <h1 id="intervalo-about-title">De un proceso a una decisión.</h1>
          <p>La demo usa un modelo de atención con Recepción, Consulta y Alta. Cambia la capacidad de Consulta y compara dos condiciones de la misma cadena.</p>
        </div>
      </header>
      <ol className="intervalo-method">
        <li>
          <h2>Configura</h2>
          <p>Elige cuántos recursos pueden atender al mismo tiempo en Consulta.</p>
        </li>
        <li>
          <h2>Ejecuta</h2>
          <p>SimPy calcula las llegadas, las colas y las salidas durante los 120 minutos del modelo.</p>
        </li>
        <li>
          <h2>Compara</h2>
          <p>Revisa el tiempo de espera y las entidades completadas con las mismas llegadas y tiempos de atención.</p>
        </li>
      </ol>
      <div className="intervalo-actions">
        <RouteLink href="/demo" navigate={navigate} className="intervalo-action">
          Probar el simulador <ArrowUpRight size={17} aria-hidden="true" />
        </RouteLink>
        <RouteLink href="/modelo" navigate={navigate} className="intervalo-link">Abrir el editor</RouteLink>
      </div>
    </section>
  )
}

function DemoRail({ capacity, running }: { capacity: ClinicCapacity; running: boolean }) {
  return (
    <section className="intervalo-rail" aria-labelledby="intervalo-rail-title">
      <header>
        <h2 id="intervalo-rail-title">Atención ambulatoria</h2>
        <span>{example.horizon} min</span>
      </header>
      <div className="intervalo-rail__route">
        <div className="intervalo-rail__track" aria-hidden="true">
          {running ? <span className="intervalo-rail__pulse" /> : null}
        </div>
        <span className="intervalo-rail__end">Entrada</span>
        <ol aria-label="Estaciones en orden">
          {example.stations.map((station) => (
            <li key={station.id} className={station.id === clinicStation ? 'intervalo-rail__consultation' : undefined}>
              <span className="intervalo-rail__station" aria-hidden="true" />
              <strong>{station.name}</strong>
              <span>{station.service.time} min</span>
              {station.id === clinicStation ? <small>{capacityLabel(capacity)}</small> : null}
            </li>
          ))}
        </ol>
        <span className="intervalo-rail__end">Salida</span>
      </div>
      <p>Recorrido ilustrativo de las estaciones.</p>
    </section>
  )
}

const waitingDefinition = 'La espera promedio suma el tiempo en cola de todo el recorrido para cada atención completada.'

function Difference({ value, unit }: { value: number | null; unit: string }) {
  if (value === null) return <>Sin dato</>
  if (value === 0) return <>Sin cambio</>
  return <>{formatNumber(Math.abs(value))} {unit}{unit ? ' ' : ''}{value < 0 ? 'menos' : 'más'}</>
}

function DemoComparison({ records }: { records: DemoResults }) {
  const base = records[1]?.result.summary
  const alternative = records[2]?.result.summary
  if (!base || !alternative) return null
  const waitDelta = base.mean_wait_minutes === null || alternative.mean_wait_minutes === null
    ? null : alternative.mean_wait_minutes - base.mean_wait_minutes

  return (
    <section className="intervalo-demo-comparison" id="comparacion" aria-labelledby="intervalo-comparison-title" tabIndex={-1}>
      <div className="intervalo-demo-comparison__intro">
        <h2 id="intervalo-comparison-title">Lo que cambia con dos recursos</h2>
        <p><strong>Consulta pasó de 1 a 2 recursos.</strong> Las llegadas y los tiempos de servicio siguen iguales. Las dos ejecuciones duran {example.horizon} minutos.</p>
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
    </section>
  )
}

function DemoProgress({ records }: { records: DemoResults }) {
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

function Demo({ navigate, onOpenDemoModel }: { navigate: Navigate; onOpenDemoModel: OpenDemoModel }) {
  const [capacity, setCapacity] = useState<ClinicCapacity>(1)
  const [records, setRecords] = useState<DemoResults>({})
  const [phase, setPhase] = useState<DemoPhase>('ready')
  const activeRequest = useRef<AbortController | null>(null)
  const focusComparison = useRef(false)
  const comparisonLink = useRef<HTMLAnchorElement>(null)
  const running = phase === 'running'
  const result = records[capacity]
  const measurement = running ? undefined : result?.result.summary
  const missingCapacity = records[1] ? 2 : 1
  const hasRun = Boolean(records[1] || records[2])
  const hasComparison = Boolean(records[1] && records[2])
  // Keep the vertical scale the same when you switch scenarios. The known zero queue still has a visible axis.
  const observedMaximum = Math.max(0, ...clinicCapacities.map((value) =>
    records[value]?.result.replications[0]?.stations.find(({ id }) => id === clinicStation)?.max_queue_length ?? 0))
  const scaleMaximum = Math.max(2, Math.ceil(observedMaximum / 2) * 2)

  useEffect(() => () => {
    activeRequest.current?.abort()
    activeRequest.current = null
  }, [])

  useEffect(() => {
    if (!hasComparison || !focusComparison.current) return
    focusComparison.current = false
    comparisonLink.current?.focus({ preventScroll: true })
  }, [hasComparison])

  function selectCapacity(next: ClinicCapacity) {
    if (next === capacity) return
    activeRequest.current?.abort()
    activeRequest.current = null
    focusComparison.current = false
    setCapacity(next)
    setPhase(records[next] ? 'complete' : 'ready')
  }

  async function simulate(next: ClinicCapacity, guided = false) {
    if (activeRequest.current) return
    const controller = new AbortController()
    activeRequest.current = controller
    focusComparison.current = guided
    setCapacity(next)
    setPhase('running')

    try {
      const outcome = await runClinicDemo(next, controller.signal)
      if (activeRequest.current !== controller) return
      setRecords((current) => ({ ...current, [next]: outcome }))
      setPhase('complete')
    } catch {
      if (activeRequest.current === controller) setPhase('error')
    } finally {
      if (activeRequest.current === controller) activeRequest.current = null
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void simulate(capacity)
  }

  const feedback = {
    ready: '',
    running: `Simulando con ${capacityLabel(capacity)}…`,
    complete: `Simulación completada con ${capacityLabel(capacity)}.`,
    error: '',
  }

  return (
    <section className="intervalo-article" aria-labelledby="intervalo-demo-title">
      <header className="intervalo-article__header">
        <div>
          <h1 id="intervalo-demo-title">Prueba otra capacidad.</h1>
          <p>¿Cuánta espera puede evitar un recurso adicional? Simula el mismo recorrido con dos capacidades en Consulta.</p>
        </div>
        <RouteLink href="/" navigate={navigate} className="intervalo-link">Volver a la portada</RouteLink>
      </header>
      <DemoProgress records={records} />
      <div className="intervalo-demo-grid">
        <DemoRail capacity={capacity} running={running} />
        <div className="intervalo-demo-controls">
          <form onSubmit={submit}>
            <fieldset>
              <legend>Recursos en Consulta</legend>
              <div className="intervalo-demo-controls__options">
                {clinicCapacities.map((value) => (
                  <label data-selected={value === capacity} key={value}>
                    <input
                      type="radio"
                      name="intervalo-capacity"
                      value={value}
                      checked={value === capacity}
                      onChange={() => selectCapacity(value)}
                    />
                    {capacityLabel(value)}
                  </label>
                ))}
              </div>
            </fieldset>
            <button type="submit" className="intervalo-action intervalo-run" aria-disabled={running || undefined}>
              {running ? 'Ejecutando simulación…' : phase === 'error' ? 'Reintentar simulación' : 'Ejecutar simulación'}
              <Play aria-hidden="true" size={15} fill="currentColor" />
            </button>
          </form>
          <p className="intervalo-demo-controls__feedback" role="status">{feedback[phase]}</p>
          {phase === 'error' && (
            <p className="intervalo-demo-controls__error" role="alert">El motor no pudo completar la simulación. Vuelve a intentarlo con la misma capacidad.</p>
          )}
          <div className="intervalo-demo-controls__result" aria-busy={running || undefined}>
            {measurement ? (
              <>
                <p>{phase === 'error' ? 'Resultado anterior de esta capacidad' : 'Calculado por SimPy'}</p>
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
                <a href="#cola-consulta" className="intervalo-link">Ver la cola <ArrowDownRight size={15} aria-hidden="true" /></a>
              </>
            ) : (
              <p>{running ? 'Calculando la espera y las atenciones completadas.' : 'Ejecuta el modelo para ver sus indicadores.'}</p>
            )}
          </div>
          {hasRun && (
            <div className="intervalo-guidance">
              {hasComparison
                ? <a ref={comparisonLink} href="#comparacion" className="intervalo-action intervalo-action--outline">Ver comparación <ArrowDownRight size={16} aria-hidden="true" /></a>
                : <button className="intervalo-action intervalo-action--outline" type="button" aria-disabled={running || undefined} onClick={() => void simulate(missingCapacity, true)}>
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
      />}
      <DemoComparison records={records} />
      <div className="intervalo-demo-next">
        {result && !running
          ? <button className="intervalo-action intervalo-action--outline" type="button" onClick={() => onOpenDemoModel(result.config)}>
            Abrir esta configuración en el editor <ArrowUpRight size={16} aria-hidden="true" />
          </button>
          : <RouteLink href="/modelo" navigate={navigate} className="intervalo-link">Abrir el editor <ArrowUpRight size={16} aria-hidden="true" /></RouteLink>}
        <p>En el editor puedes cambiar el proceso y probar otros escenarios.</p>
      </div>
    </section>
  )
}

export function IntervaloPublic({ page, navigate, onOpenDemoModel }: {
  page: PublicPage
  navigate: Navigate
  onOpenDemoModel: OpenDemoModel
}) {
  return (
    <main id="contenido" className="intervalo-public" tabIndex={-1}>
      {page === 'home' && <Home navigate={navigate} />}
      {page === 'demo' && <Demo navigate={navigate} onOpenDemoModel={onOpenDemoModel} />}
      {page === 'about' && <About navigate={navigate} />}
    </main>
  )
}
