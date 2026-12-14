import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { LabTrace } from './LabTrace'
import { assess, compare, difference, fmt, sign, trace, variability } from './labResults'
import type { Outcome } from './labResults'
import { patterns } from './processExamples'
import type { Conditions, Sector } from './processExamples'

type Settings = { sector: Sector; settings: Conditions; capacity: number }
type Experiment = Settings & { runs: Outcome[]; current: Outcome }

// The parent keys each request by its simulation inputs. Switching keys removes
// the previous result before starting another request, even on an A-B-A change.
function Calculation<T>({
  load,
  children,
  primary = false,
}: {
  load: (signal: AbortSignal) => Promise<T>
  children: (result: T) => ReactNode
  primary?: boolean
}) {
  const [result, setResult] = useState<{ value: T } | { error: true }>()
  const [retry, setRetry] = useState(0)
  const [request] = useState(() => load)
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(
      async () => {
        try {
          const value = await request(controller.signal)
          if (!controller.signal.aborted) setResult({ value })
        } catch {
          if (!controller.signal.aborted) {
            controller.abort()
            setResult({ error: true })
          }
        }
      },
      primary ? 160 : 0,
    )
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [request, primary, retry])
  if (!result)
    return (
      <p className="lab-loading" role="status">
        {primary ? 'SimPy está comparando tres capacidades…' : 'Calculando detalle…'}
      </p>
    )
  if ('error' in result)
    return (
      <div className="lab-error">
        <p role="alert">
          No se pudo calcular {primary ? 'la comparación' : 'el detalle'}. Conservamos tus ajustes.
        </p>
        <button
          type="button"
          onClick={() => {
            setResult(undefined)
            setRetry(retry + 1)
          }}
        >
          {primary ? 'Reintentar comparación' : 'Reintentar detalle'}
        </button>
      </div>
    )
  return children(result.value)
}

function Bar({ ratio }: { ratio: number }) {
  return (
    <span aria-hidden="true" className="lab-bar">
      <i style={{ width: 100 * ratio + '%' }} />
    </span>
  )
}

function ScenarioTable({ runs, capacity, sector, settings }: Experiment) {
  const scale = Math.max(1, ...runs.map((r) => r.completed))
  return (
    <table>
      <caption>
        {sector.name === 'Servicios' ? 'Promedios en ' : 'Resultados en '}
        {settings.horizon} min
      </caption>
      <thead>
        <tr>
          <th scope="col">Puestos</th>
          <th scope="col">Salidas</th>
          <th scope="col">Espera (min)</th>
          <th scope="col">Salidas/h</th>
        </tr>
      </thead>
      <tbody>
        {runs.map((run, i) => (
          <tr key={i} data-active={capacity === i + 1}>
            <th scope="row">
              {i + 1}
              {capacity === i + 1 && <span className="sr-only"> puestos seleccionados</span>}
            </th>
            <td>
              <div className="lab-completed">
                <Bar ratio={run.completed / scale} />
                {fmt(run.completed)}
              </div>
            </td>
            <td>{fmt(run.wait)}</td>
            <td>{fmt(run.throughput)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Reading({ sector, runs, current, capacity, settings }: Experiment) {
  const [first, second, third] = [runs[0]!, runs[1]!, runs[2]!]
  const prev = capacity === 3 ? second : first
  const next = capacity === 3 ? third : second
  const before = capacity === 3 ? 2 : 1
  const completed = current.completed
  const max = (r: Outcome, i: number) => r.stations[i]!.max_queue_length
  const pressure =
    max(first, 1) > max(first, 2) &&
    max(third, 2) > max(third, 1) &&
    max(first, 1) > max(third, 1) &&
    max(first, 2) < max(third, 2)
  const marginal = third.completed - second.completed
  const gain = next.completed - prev.completed
  const avgLoad = settings.times[1]! / (settings.interval * capacity)
  function explanation() {
    switch (sector.name) {
      case 'Manufactura':
        return pressure
          ? 'Al pasar de uno a tres puestos, el pico de Ensamble baja de ' +
              max(first, 1) +
              ' a ' +
              max(third, 1) +
              ' y el de Control sube de ' +
              max(first, 2) +
              ' a ' +
              max(third, 2) +
              '. Prueba a acortar el control.'
          : 'Compara las colas de cada etapa. Una utilización alta por sí sola no identifica la restricción.'
      case 'Logística':
        return marginal > 0
          ? 'El tercer operario añade ' +
              fmt(marginal) +
              ' pedidos terminados frente a dos. Prueba otro nivel de demanda.'
          : 'El tercer operario no aumenta los despachos en este turno. Revisa la espera antes de decidir.'
      case 'Servicios':
        return avgLoad < 1 && current.stations[1]!.mean_queue_length > 0
          ? 'La demanda media es inferior a la capacidad de Atención, pero hubo cola. Compara los patrones con las mismas medias.'
          : avgLoad >= 1
            ? 'La demanda nominal iguala o supera la capacidad de Atención. Prueba con más puestos.'
            : 'Compara los patrones con las mismas medias para aislar el efecto de la variabilidad.'
      case 'Administración':
        return 'La jornada empieza vacía. Los expedientes pendientes incluyen tanto los que esperan como los que aún se procesan.'
      case 'Salud':
        return marginal === 0
          ? 'El tercer consultorio no añade altas.' +
              (second.wait === 0
                ? ' Con dos, quienes terminaron ya tenían espera cero.'
                : ' Compara también la espera.')
          : 'Pasar de dos a tres consultorios cambia las altas en ' +
              difference(second.completed, third.completed) +
              '.'
    }
  }
  return (
    <>
      <div className="lab-finding" role="status">
        <p className="lab-outcome">
          {fmt(completed)} de {fmt(current.admitted)} recorridos completos
          {current.config.replications > 1 ? ' por réplica en promedio' : ''}.
        </p>
        <p>{explanation()}</p>
      </div>
      <p className="lab-delta">
        De {before} a {before + 1} puestos · {fmt(prev.completed)} → {fmt(next.completed)} salidas
        {gain === 0 ? ' (sin cambio)' : ' · ' + difference(prev.completed, next.completed)}
      </p>
      {sector.name === 'Manufactura' && (
        <div className="lab-bars">
          <h4>Cola máxima por estación</h4>
          {current.stations.map((s, i) => (
            <div className="lab-load" key={s.id}>
              <span>{s.name}</span>
              <Bar
                ratio={
                  max(current, i) / Math.max(1, ...runs.flatMap((r) => r.stations.map((x) => x.max_queue_length)))
                }
              />
              <span>{max(current, i)} uds.</span>
            </div>
          ))}
        </div>
      )}
      {sector.name === 'Logística' && (
        <div className="lab-margins">
          <div>
            <strong>{sign(second.completed - first.completed)}</strong> pedidos con el segundo operario
          </div>
          <div>
            <strong>{sign(marginal)}</strong> pedidos con el tercero
          </div>
        </div>
      )}
      {sector.name === 'Salud' && (
        <div className="lab-bars">
          <h4>Tiempo disponible sin ocupar en Consulta</h4>
          {runs.map((r, i) => (
            <div className="lab-load" key={i}>
              <span>
                {i + 1} {i ? 'puestos' : 'puesto'}
              </span>
              <Bar ratio={1 - r.stations[1]!.utilization} />
              <span>{fmt((1 - r.stations[1]!.utilization) * 100)} %</span>
            </div>
          ))}
        </div>
      )}
      <p className="lab-peak">
        {fmt(current.pending)} recorridos pendientes al cierre
        {current.config.replications > 1 ? ' en promedio' : ''}.
      </p>
    </>
  )
}

function Variation({ sector, settings, capacity, current }: Experiment) {
  return (
    <Calculation load={(signal) => variability(sector, settings, capacity, current, signal)}>
      {(series) => (
        <div className="lab-bars">
          <h4>Espera con las mismas medias</h4>
          {series.map((r, i) => (
            <div key={i} className="lab-load" data-selected={r === current}>
              <span>{patterns[i]!.label}</span>
              <Bar ratio={(r.wait ?? 0) / Math.max(1, ...series.map((s) => s.wait ?? 0))} />
              <span>{fmt(r.wait)} min</span>
            </div>
          ))}
          <p className="lab-note">
            Atención con {capacity} {capacity === 1 ? 'puesto' : 'puestos'}. Cada patrón aleatorio usa 24 réplicas.
            El fijo se calcula una vez.
          </p>
          {current.sd !== null && (
            <p className="lab-note">
              Desviación estándar del rendimiento entre réplicas: {fmt(current.sd)} salidas/h.
            </p>
          )}
        </div>
      )}
    </Calculation>
  )
}

function Goal({
  runs,
  capacity,
  waitGoal,
  target,
}: {
  runs: Outcome[]
  capacity: number
  waitGoal: boolean
  target: number
}) {
  const { scores, minimum } = assess(runs, waitGoal, target)
  const score = scores[capacity - 1]!
  const count = runs[capacity - 1]!.config.replications
  return (
    <section className="lab-goal">
      <strong>
        {minimum === null
          ? 'Ninguna de las tres capacidades cumple la meta.'
          : 'Mínimo evaluado que cumple: ' + minimum + (minimum === 1 ? ' puesto.' : ' puestos.')}
      </strong>
      <p>
        {score.passed ? 'Meta alcanzada' : 'Meta sin alcanzar'} con {capacity}{' '}
        {capacity === 1 ? 'puesto' : 'puestos'}.
        {count > 1 && ' Cumplen ' + score.met + ' de ' + count + ' réplicas. Se exige al menos el 90 %.'}
        {score.unknown > 0 && ' Sin dato de espera en ' + score.unknown + ' réplicas.'}
      </p>
      {score.interval && (
        <p>
          IC de Wilson del 95&nbsp;% sobre las réplicas evaluables: {fmt(score.interval.lower * 100)}–
          {fmt(score.interval.upper * 100)} %.
        </p>
      )}
    </section>
  )
}

function Timeline({ runs, current, stage, capacity, sector, settings }: Experiment & { stage: number }) {
  const [open, setOpen] = useState(false)
  const admin = sector.name === 'Administración'
  if (current.config.replications !== 1) return null
  return (
    <>
      <button type="button" className="lab-trace-button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Ocultar evolución' : 'Ver evolución'} de la cola de {sector.stations[stage]}
      </button>
      {(open || admin) && (
        <Calculation
          key={stage + '-' + capacity}
          load={async (signal) => {
            const chosen = trace(current, stage, signal)
            const [selected, base] = await Promise.all([
              chosen,
              capacity === 1 ? chosen : trace(runs[0]!, stage, signal),
            ])
            return { base, selected }
          }}
        >
          {({ selected, base }) => (
            <>
              {admin && (
                <div className="lab-close">
                  <h4>Estado al cierre de la jornada</h4>
                  <div className="lab-band" aria-hidden="true">
                    {[current.completed, selected.in_service, selected.waiting].map((v, i) => (
                      <i key={i} style={{ width: (100 * v) / current.admitted + '%' }} />
                    ))}
                  </div>
                  <p>
                    <strong>{current.completed}</strong> archivados · <strong>{selected.in_service}</strong> en
                    proceso · <strong>{selected.waiting}</strong> en cola
                  </p>
                </div>
              )}
              {open && (
                <LabTrace
                  sector={sector}
                  base={base.points}
                  selected={selected.points}
                  station={sector.stations[stage]!}
                  capacity={capacity}
                  horizon={settings.horizon}
                />
              )}
            </>
          )}
        </Calculation>
      )}
    </>
  )
}

export function LaboratoryResults(props: Settings & { stage: number; target: number; waitGoal: boolean }) {
  const { sector, settings, capacity, stage, target, waitGoal } = props
  return (
    <Calculation primary load={(signal) => compare(sector, settings, signal)}>
      {(runs) => {
        const current = runs[capacity - 1]!
        const data = { runs, sector, capacity, settings, current }
        return (
          <>
            <ScenarioTable {...data} />
            {runs.some((r) => r.wait === null) && (
              <p className="lab-note">— indica que nadie terminó el recorrido y la espera no se puede estimar.</p>
            )}
            {sector.name === 'Salud' &&
              Math.ceil(settings.horizon / settings.interval) > current.config.arrivals.limit && (
                <p className="lab-note">
                  Límite de 40 pacientes alcanzado. La última llegada ocurre en el minuto {39 * settings.interval}.
                </p>
              )}
            <Reading {...data} />
            {sector.name === 'Servicios' && <Variation key={capacity} {...data} />}
            <Timeline {...data} stage={stage} />
            <Goal runs={runs} capacity={capacity} target={target} waitGoal={waitGoal} />
            <details>
              <summary>Utilización por estación</summary>
              {current.stations.map((s, i) => (
                <div className="lab-load" key={s.id}>
                  <span>
                    {s.name} ×{current.config.stations[i]!.capacity}
                  </span>
                  <Bar ratio={s.utilization} />
                  <span>{fmt(s.utilization * 100)} %</span>
                </div>
              ))}
              <p className="lab-note">
                El porcentaje mide la fracción de tiempo ocupado de todos los puestos de cada etapa.
              </p>
            </details>
          </>
        )
      }}
    </Calculation>
  )
}
