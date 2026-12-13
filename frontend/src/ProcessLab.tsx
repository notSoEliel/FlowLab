import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { IndustryScene } from './IndustryScene'
import type { ProcessExample } from './clinicDemo'
import { processExample, sectors } from './processExamples'
import type { Sector } from './processExamples'
import { formatNumber, runSimulation } from './simulation'
import type { SimulationResult } from './simulation'
import './process-lab.css'

const capacities = [1, 2, 3]
type Run = SimulationResult['replications'][number]
type Comparison = { runs: Run[] } | { error: true }

async function runCase(sector: Sector, interval: number, capacity: number, signal: AbortSignal) {
  const { config } = processExample(sector, interval, capacity)
  const [run] = (await runSimulation(config, signal)).replications
  if (!run || run.admitted <= 0 || run.stations.length !== config.stations.length ||
    run.stations.some((s, i) => s.id !== config.stations[i]?.id) ||
    run.admitted !== run.completed + run.pending) throw new Error('Respuesta de simulación incompatible.')
  return run
}

function ComparisonResults({ runs, capacity }: { runs: Run[]; capacity: number }) {
  const selected = runs[capacity - 1]!
  const peak = Math.max(...selected.stations.map(s => s.max_queue_length))
  const busiest = selected.stations.filter(s => s.max_queue_length === peak).map(s => s.name).join(' y ')
  const change = selected.completed - runs[0]!.completed
  const next = runs[capacity]
  const insight = next?.completed === selected.completed
    ? 'Un puesto más no aumenta las salidas.'
    : next
      ? `Con otro puesto se completarían ${next.completed} recorridos.`
      : selected.completed === runs[1]!.completed
        ? 'El tercer puesto no aumenta las salidas frente a dos.'
        : `${change} más que con un puesto.`
  return <>
    <table>
      <caption>Resultados en dos horas</caption>
      <thead><tr><th scope="col">Puestos</th><th scope="col">Salidas</th><th scope="col">Espera media</th><th scope="col">Salidas/h</th></tr></thead>
      <tbody>{runs.map((run, i) => (
        <tr key={i} data-active={capacity === i + 1}>
          <th scope="row">{i + 1}{capacity === i + 1 && <span className="sr-only"> puestos seleccionados</span>}</th>
          <td><div className="lab-completed"><span className="lab-bar"><i style={{ width: `${100 * run.completed / run.admitted}%` }} /></span>{run.completed}</div></td>
          <td>{formatNumber(run.mean_wait_minutes)} min</td><td>{formatNumber(run.throughput_per_hour)}</td>
        </tr>
      ))}</tbody>
    </table>
    <p className="lab-outcome" role="status">{selected.completed} de {selected.admitted} recorridos completos. {capacity === 2 && change > 0 && `${change} más que con un puesto. `}{insight}</p>
    <h4>Utilización de recursos</h4>
    {selected.stations.map(s => (
      <div className="lab-load" key={s.id}>
        <span>{s.name}</span><span className="lab-bar"><i style={{ width: `${100 * s.utilization}%` }} /></span>
        <span>{formatNumber(Math.round(s.utilization * 1000) / 10)} %</span>
      </div>
    ))}
    <p className="lab-peak">{peak ? <>Cola máxima en <strong>{busiest}</strong> con {peak} en espera.</> : 'Nadie tuvo que esperar.'} {selected.pending === 1 ? 'Queda un recorrido pendiente' : `Quedan ${selected.pending} recorridos pendientes`} al cierre.</p>
  </>
}

function Analysis({ sector, interval, capacity }: { sector: Sector; interval: number; capacity: number }) {
  const [comparison, setComparison] = useState<Comparison>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const runs = await Promise.all(capacities.map(c => runCase(sector, interval, c, controller.signal)))
        if (!controller.signal.aborted) setComparison({ runs })
      } catch {
        if (!controller.signal.aborted) {
          controller.abort()
          setComparison({ error: true })
        }
      }
    }, 180)
    return () => { clearTimeout(timer); controller.abort() }
  }, [sector, interval, attempt])
  if (!comparison) return <p className="lab-loading" role="status">SimPy está comparando tres capacidades…</p>
  if ('error' in comparison) return <>
    <p role="alert">No se pudo calcular la comparación. Conservamos tus ajustes.</p>
    <button type="button" onClick={() => { setComparison(undefined); setAttempt(attempt + 1) }}>Reintentar comparación</button>
  </>
  return <ComparisonResults runs={comparison.runs} capacity={capacity} />
}

export function ProcessLab({ onOpenDemoModel }: { onOpenDemoModel: (model: ProcessExample) => void }) {
  const [sectorId, setSectorId] = useState(0)
  const [capacity, setCapacity] = useState(2)
  const [interval, setIntervalMinutes] = useState(6)
  const sector = sectors[sectorId]!
  const section = useRef<HTMLElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setVisible(true)
        observer.disconnect()
      }
    }, { rootMargin: '320px' })
    observer.observe(section.current!)
    return () => observer.disconnect()
  }, [])
  return <section className="process-lab" id="laboratorio" aria-labelledby="lab-title" tabIndex={-1} ref={section}>
    <div className="lab-inner">
      <h2 id="lab-title">Laboratorio de experimentos</h2>
      <div className="lab-sectors" role="group" aria-label="Sector del experimento">
        {sectors.map(({ name }, i) => <button key={name} type="button" aria-pressed={i === sectorId} onClick={() => setSectorId(i)}>{name}</button>)}
      </div>
      <div className="lab-panel">
        <div className="lab-model">
          <h3>{sector.question}</h3>
          <IndustryScene sector={sectorId} capacity={capacity} />
          <ol className="lab-stages" aria-label="Tiempos por etapa">
            {sector.stations.map((name, i) => <li key={name}><strong>{name}</strong>{sector.times[i]} min</li>)}
          </ol>
          <div className="lab-inputs">
            <div><label htmlFor="lab-interval">Una llegada cada <b>{interval} min</b></label>
              <input id="lab-interval" type="range" min={4} max={10} value={interval} aria-valuetext={`${interval} minutos`}
                onChange={e => setIntervalMinutes(e.currentTarget.valueAsNumber)} /></div>
            <fieldset><legend>Puestos en {sector.stations[1]}</legend>
              {capacities.map(c => <button key={c} type="button" aria-pressed={capacity === c} onClick={() => setCapacity(c)}>{c}</button>)}
            </fieldset>
          </div>
          <button className="lab-open" type="button" onClick={() => onOpenDemoModel(processExample(sector, interval, capacity))}>
            Editar este modelo <ArrowUpRight size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="lab-analysis">
          {visible && <Analysis key={`${sectorId}-${interval}`} sector={sector} interval={interval} capacity={capacity} />}
        </div>
      </div>
      <p className="lab-method">Estos ejemplos usan tiempos fijos, dos puestos en {sector.stations[0]} y uno en {sector.stations[2]}. SimPy calcula cada escenario durante 120 minutos. La espera media solo incluye recorridos completos. «Editar este modelo» conserva los ajustes seleccionados.</p>
    </div>
  </section>
}
