import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { IndustryScene } from './IndustryScene'
import type { ProcessExample } from './clinicDemo'
import { capacities, defaults, processExample, sectors } from './processExamples'
import type { Conditions } from './processExamples'
import { LaboratoryResults } from './LaboratoryResults'
import './process-lab.css'

type OpenModel = { onOpenDemoModel: (model: ProcessExample) => void }

function Workbench({ sectorId, onOpenDemoModel, visible }: OpenModel & { sectorId: number; visible: boolean }) {
  const sector = sectors[sectorId]!
  const services = sector.name === 'Servicios'
  const [capacity, setCapacity] = useState(services ? 1 : 2)
  const [stage, setStage] = useState(1)
  const [settings, setSettings] = useState(() => defaults(sector))
  const [waitGoal, setWaitGoal] = useState(services)
  const [target, setTarget] = useState<number>(sector.goal)
  const update = (patch: Partial<Conditions>) => setSettings({ ...settings, ...patch })
  const { times, interval, horizon, randomArrivals, randomService } = settings
  function reset() {
    setCapacity(services ? 1 : 2)
    setStage(1)
    setSettings(defaults(sector))
    setWaitGoal(services)
    setTarget(sector.goal)
  }
  return (
    <div className="lab-panel">
      <div className="lab-model">
        <div className="lab-head">
          <span>
            0{sectorId + 1} / {sector.focus}
          </span>
          <button type="button" onClick={reset}>
            Restablecer
          </button>
        </div>
        <h3>{sector.question}</h3>
        <IndustryScene sector={sectorId} capacity={capacity} active={stage} />
        <p className="lab-note">Esquema conceptual · Selecciona una etapa para ajustarla</p>
        <div className="lab-stages" role="group" aria-label="Etapas del experimento">
          {sector.stations.map((name, i) => (
            <button type="button" key={name} aria-pressed={stage === i} onClick={() => setStage(i)}>
              <strong>{name}</strong>
              {i === 1 && randomService ? 'μ ' : ''}
              {times[i]} min × {[2, capacity, 1][i]}
            </button>
          ))}
        </div>
        {sector.name === 'Logística' && (
          <div className="lab-options" role="group" aria-label="Demanda">
            {['Normal', 'Pico', 'Extraordinaria'].map((name, i) => {
              const value = [6, 3, 2][i]!
              return (
                <button
                  type="button"
                  key={name}
                  aria-pressed={interval === value}
                  onClick={() => update({ interval: value })}
                >
                  {name}
                </button>
              )
            })}
          </div>
        )}
        {services && (
          <div className="lab-options">
            <button
              type="button"
              aria-pressed={randomArrivals}
              onClick={() => update({ randomArrivals: !randomArrivals })}
            >
              Llegadas aleatorias
            </button>
            <button
              type="button"
              aria-pressed={randomService}
              onClick={() => update({ randomService: !randomService })}
            >
              Atención variable
            </button>
          </div>
        )}
        <div className="lab-inputs">
          <div>
            <label htmlFor="lab-interval">
              {randomArrivals ? 'Media entre llegadas' : 'Una llegada cada'} <b>{interval} min</b>
            </label>
            <input
              id="lab-interval"
              type="range"
              min={2}
              max={10}
              value={interval}
              aria-valuetext={interval + ' minutos'}
              onChange={(e) => update({ interval: e.currentTarget.valueAsNumber })}
            />
          </div>
          <fieldset>
            <legend>Puestos en {sector.stations[1]}</legend>
            {capacities.map((c) => (
              <button type="button" key={c} aria-pressed={capacity === c} onClick={() => setCapacity(c)}>
                {c}
              </button>
            ))}
          </fieldset>
        </div>
        <details className="lab-controls">
          <summary>
            Ajustes y meta · {waitGoal ? 'Espera ≤ ' + target + ' min' : '≥ ' + target + ' ' + sector.unit}
          </summary>
          <div>
            <label>
              {sector.stations[stage]} (min){stage === 1 && randomService ? ' · media' : ''}
              <select
                value={times[stage]}
                onChange={(e) =>
                  update({ times: times.map((t, i) => (i === stage ? Number(e.target.value) : t)) })
                }
              >
                {Array.from({ length: 20 }, (_, i) => (
                  <option key={i}>{i + 1}</option>
                ))}
              </select>
            </label>
            <label>
              Turno (min)
              <select value={horizon} onChange={(e) => update({ horizon: Number(e.target.value) })}>
                {[60, 120, 180, 240, 480].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Objetivo
              <select
                value={waitGoal ? 'wait' : 'out'}
                onChange={(e) => {
                  setWaitGoal(e.target.value === 'wait')
                  setTarget(e.target.value === 'wait' ? 5 : services ? 25 : sector.goal)
                }}
              >
                <option value="wait">Espera máxima media</option>
                <option value="out">Salidas mínimas</option>
              </select>
            </label>
            <label>
              {waitGoal ? 'Minutos de espera' : 'Cantidad de salidas'}
              <select value={target} onChange={(e) => setTarget(Number(e.target.value))}>
                {Array.from({ length: waitGoal ? 61 : 240 }, (_, i) => (
                  <option key={i}>{waitGoal ? i : i + 1}</option>
                ))}
              </select>
            </label>
          </div>
        </details>
        <button
          className="lab-open"
          type="button"
          onClick={() =>
            onOpenDemoModel({
              ...processExample(sector, interval, capacity, settings),
              stationId: 'etapa-' + (stage + 1),
            })
          }
        >
          Editar este modelo <ArrowUpRight size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="lab-analysis">
        {visible && (
          <LaboratoryResults
            key={JSON.stringify(settings)}
            {...{ sector, settings, stage, capacity, target, waitGoal }}
          />
        )}
      </div>
    </div>
  )
}

export function ProcessLab({ onOpenDemoModel }: { onOpenDemoModel: (model: ProcessExample) => void }) {
  const [sectorId, setSectorId] = useState(0)
  const section = useRef<HTMLElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '320px' },
    )
    observer.observe(section.current!)
    return () => observer.disconnect()
  }, [])
  return (
    <section className="process-lab" id="laboratorio" aria-labelledby="lab-title" tabIndex={-1} ref={section}>
      <div className="lab-inner">
        <h2 id="lab-title">Laboratorio de experimentos</h2>
        <div className="lab-sectors" role="group" aria-label="Sector del experimento">
          {sectors.map(({ name }, i) => (
            <button key={name} type="button" aria-pressed={i === sectorId} onClick={() => setSectorId(i)}>
              {name}
            </button>
          ))}
        </div>
        <Workbench key={sectorId} {...{ sectorId, visible, onOpenDemoModel }} />
        <details className="lab-method">
          <summary>Cómo calcula SimPy estos resultados</summary>
          <p>
            El turno empieza vacío con la primera llegada en el minuto cero. Se cuentan eventos anteriores al
            cierre. Límite de llegadas: {sectorId === 4 ? 40 : 500}. Cada etapa indica minutos por unidad y número
            de puestos en paralelo. Solo varía la capacidad central entre filas.
          </p>
          <p>
            La espera suma el tiempo en todas las colas de los recorridos completos. Las salidas por hora se
            calculan sobre el turno completo. Los pendientes siguen en cola o en servicio. En los modelos fijos
            puedes reproducir la cola de la etapa seleccionada por minuto.
          </p>
          <p>
            Servicios permite intervalos y tiempos de atención exponenciales con la misma media que sus
            equivalentes fijos. Se usan 24 réplicas independientes por patrón aleatorio con semilla inicial 42. La
            espera agrupa recorridos completos. El resto son promedios por réplica.
          </p>
          <p>
            La meta exige 22 de 24 éxitos en modelos aleatorios. Una espera sin observaciones no suma éxitos. El
            intervalo de Wilson estima la proporción de éxito entre réplicas evaluables. La desviación estándar
            describe dispersión entre turnos. Las sugerencias se basan en reglas y requieren comprobar cada cambio.
            No se estiman costos.
          </p>
        </details>
      </div>
    </section>
  )
}
