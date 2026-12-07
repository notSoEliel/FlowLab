import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowUpRight, Play } from 'lucide-react'
import { RouteLink } from './navigation'
import { exampleModel, formatNumber, runSimulation, toSimulationRequest } from './simulation'
import type { SimulationResult } from './simulation'
import './intervalo-public.css'

type PublicPage = 'home' | 'demo' | 'about'
type Navigate = (path: string) => void
type Capacity = 1 | 2
type DemoResults = Partial<Record<Capacity, SimulationResult>>
type DemoPhase = 'ready' | 'running' | 'complete' | 'error'

const example = exampleModel()
const capacities = [1, 2] as const
const consultationId = 'consulta'
const verifiedWaitingMinutes: Record<Capacity, number> = { 1: 13, 2: 0 }

function capacityLabel(capacity: Capacity) {
  return capacity === 1 ? '1 recurso' : '2 recursos'
}

function Home({ navigate }: { navigate: Navigate }) {
  return (
    <>
      <section className="intervalo-hero" aria-labelledby="intervalo-title">
        <div>
          <h1 id="intervalo-title">Una ventanilla puede cambiar toda la espera.</h1>
          <p className="intervalo-hero__intro">Prueba un cambio pequeño y mira qué sucede con las personas que completan el recorrido.</p>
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
          {capacities.map((capacity) => (
            <div className="intervalo-case__reading" key={capacity}>
              <dt>Espera con {capacityLabel(capacity)}</dt>
              <dd>{verifiedWaitingMinutes[capacity]} <span>min</span></dd>
            </div>
          ))}
        </dl>
        <RouteLink href="/demo" navigate={navigate} className="intervalo-link">
          Ver comparación <ArrowUpRight size={15} aria-hidden="true" />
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

function DemoRail({ capacity, running }: { capacity: Capacity; running: boolean }) {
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
            <li key={station.id} className={station.id === consultationId ? 'intervalo-rail__consultation' : undefined}>
              <span className="intervalo-rail__station" aria-hidden="true" />
              <strong>{station.name}</strong>
              <span>{station.service.time} min</span>
              {station.id === consultationId ? <small>{capacityLabel(capacity)}</small> : null}
            </li>
          ))}
        </ol>
        <span className="intervalo-rail__end">Salida</span>
      </div>
      <p>Recorrido ilustrativo de las estaciones.</p>
    </section>
  )
}

function DemoComparison({ records }: { records: DemoResults }) {
  const count = capacities.filter((capacity) => records[capacity]).length
  return (
    <section className="intervalo-demo-comparison" id="comparacion" aria-labelledby="intervalo-comparison-title" tabIndex={-1}>
      <h2 id="intervalo-comparison-title">Compara las dos capacidades.</h2>
      <p>El horizonte, las llegadas y los tiempos de servicio permanecen iguales.</p>
      {count < 2 ? (
        <p className="intervalo-demo-comparison__hint">
          {count === 0 ? 'Ejecuta las dos capacidades para comparar tus resultados.' : 'Ejecuta la otra capacidad para completar la comparación.'}
        </p>
      ) : (
        <table>
          <thead>
            <tr><th scope="col">Capacidad</th><th scope="col">Espera promedio</th><th scope="col">Completadas</th></tr>
          </thead>
          <tbody>
            {capacities.map((capacity) => {
              const summary = records[capacity]?.summary
              if (!summary) return null
              return (
                <tr key={capacity}>
                  <th scope="row">{capacityLabel(capacity)}</th>
                  <td>{summary.mean_wait_minutes === null ? 'Sin dato' : `${formatNumber(summary.mean_wait_minutes)} min`}</td>
                  <td>{formatNumber(summary.completed_mean)} ent.</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </section>
  )
}

function Demo({ navigate }: { navigate: Navigate }) {
  const [capacity, setCapacity] = useState<Capacity>(1)
  const [records, setRecords] = useState<DemoResults>({})
  const [phase, setPhase] = useState<DemoPhase>('ready')
  const activeRequest = useRef<AbortController | null>(null)
  const running = phase === 'running'
  const result = records[capacity]
  const measurement = running ? undefined : result?.summary

  useEffect(() => () => {
    const controller = activeRequest.current
    activeRequest.current = null
    controller?.abort()
  }, [])

  function selectCapacity(next: Capacity) {
    if (next === capacity) return
    activeRequest.current?.abort()
    activeRequest.current = null
    setCapacity(next)
    setPhase(records[next] ? 'complete' : 'ready')
  }

  async function simulate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (activeRequest.current) return
    const controller = new AbortController()
    activeRequest.current = controller
    setPhase('running')

    try {
      const model = exampleModel()
      model.stations = model.stations.map((station) =>
        station.id === consultationId ? { ...station, capacity: String(capacity) } : station,
      )
      const outcome = await runSimulation(toSimulationRequest(model), controller.signal)
      if (activeRequest.current !== controller) return
      setRecords((current) => ({ ...current, [capacity]: outcome }))
      setPhase('complete')
    } catch {
      if (activeRequest.current === controller) setPhase('error')
    } finally {
      if (activeRequest.current === controller) activeRequest.current = null
    }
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
          <p>Cambia únicamente los recursos de Consulta.</p>
        </div>
        <RouteLink href="/" navigate={navigate} className="intervalo-link">Volver a la portada</RouteLink>
      </header>
      <div className="intervalo-demo-grid">
        <DemoRail capacity={capacity} running={running} />
        <div className="intervalo-demo-controls">
          <form onSubmit={simulate}>
            <fieldset>
              <legend>Recursos en Consulta</legend>
              <div className="intervalo-demo-controls__options">
                {capacities.map((value) => (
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
          {phase === 'error' ? (
            <p className="intervalo-demo-controls__error" role="alert">El motor no pudo completar la simulación. Vuelve a intentarlo con la misma capacidad.</p>
          ) : null}
          <div className="intervalo-demo-controls__result" aria-busy={running || undefined}>
            {measurement ? (
              <>
                <p>{phase === 'error' ? 'Resultado anterior de esta sesión' : 'Calculado por SimPy'}</p>
                <dl>
                  <div>
                    <dt>Espera promedio</dt>
                    <dd>{measurement.mean_wait_minutes === null ? 'Sin dato' : <>{formatNumber(measurement.mean_wait_minutes)} <span>min</span></>}</dd>
                  </div>
                  <div>
                    <dt>Completadas</dt>
                    <dd>{formatNumber(measurement.completed_mean)} <span>ent.</span></dd>
                  </div>
                </dl>
                {records[1] && records[2] ? (
                  <a href="#comparacion" className="intervalo-link">Comparar 1 y 2 recursos <ArrowUpRight size={15} aria-hidden="true" /></a>
                ) : null}
              </>
            ) : (
              <p>{running ? 'Calculando la espera y las entidades completadas.' : 'Ejecuta el modelo para ver sus indicadores.'}</p>
            )}
          </div>
        </div>
      </div>
      <DemoComparison records={records} />
      <div className="intervalo-demo-next">
        <RouteLink href="/modelo" navigate={navigate} className="intervalo-link">Abrir el editor <ArrowUpRight size={15} aria-hidden="true" /></RouteLink>
        <p>En la demo se usa un ejemplo temporal. Para trabajar con tus propios escenarios, abre el editor.</p>
      </div>
    </section>
  )
}

export function IntervaloPublic({ page, navigate }: { page: PublicPage; navigate: Navigate }) {
  const Page = page === 'home' ? Home : page === 'demo' ? Demo : About
  return (
    <main id="contenido" className="intervalo-public" tabIndex={-1}>
      <Page navigate={navigate} />
    </main>
  )
}
