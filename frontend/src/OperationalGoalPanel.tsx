import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { evaluateOperationalTargets } from './operationalGoals'
import type { OperationalTargets } from './operationalGoals'
import { formatNumber } from './simulation'
import type { SimulationResult } from './simulation'
import './experiments.css'

export type GoalSample = { label: string; result: SimulationResult; stochastic: boolean }

export function OperationalGoals({ getSamples }: { getSamples: (signal: AbortSignal) => Promise<GoalSample[]> }) {
  const id = useId()
  const request = useRef<AbortController | null>(null)
  const [feedback, setFeedback] = useState('')
  const [pending, setPending] = useState(false)
  const [assessment, setAssessment] = useState<{ samples: GoalSample[]; targets: OperationalTargets } | null>(null)

  useEffect(() => () => request.current?.abort(), [])

  async function evaluate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current) return
    const fields = new FormData(event.currentTarget)
    const wait = String(fields.get('wait') ?? '')
    const completed = String(fields.get('completed') ?? '')
    const maxWait = wait === '' ? null : Number(wait)
    const minCompleted = completed === '' ? null : Number(completed)
    if (maxWait === null && minCompleted === null) {
      setFeedback('Ingresa un límite de espera, una meta de completadas o ambos.')
      return
    }
    if ((maxWait !== null && (!Number.isFinite(maxWait) || maxWait < 0)) ||
        (minCompleted !== null && (!Number.isSafeInteger(minCompleted) || minCompleted < 0))) {
      setFeedback('Ingresa una espera no negativa y un número entero de completadas.')
      return
    }

    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setFeedback('')
    setAssessment(null)
    try {
      const samples = await getSamples(controller.signal)
      if (!controller.signal.aborted) setAssessment({ samples, targets: { maxWait, minCompleted } })
    } catch (error) {
      if (!controller.signal.aborted) setFeedback(error instanceof Error ? error.message : 'No se pudieron cargar las réplicas. Vuelve a intentar.')
    } finally {
      request.current = null
      if (!controller.signal.aborted) setPending(false)
    }
  }

  return (
    <section className="experiment-goals" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>Objetivos por réplica</h3>
      <form className="experiment-form" onSubmit={(event) => void evaluate(event)}>
        <div className="field">
          <label htmlFor={`${id}-wait`}>Espera media máxima (min)</label>
          <input id={`${id}-wait`} name="wait" type="number" min="0" step="any" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-completed`}>Mínimo de completadas</label>
          <input id={`${id}-completed`} name="completed" type="number" min="0" step="1" />
        </div>
        <button className="button button--primary" type="submit" aria-disabled={pending || undefined}>Evaluar objetivos</button>
      </form>
      <p className="experiment-note">Puedes dejar un campo vacío. Si defines ambos, la réplica debe cumplir los dos.</p>
      <p role="status">{pending ? 'Consultando las réplicas…' : assessment ? 'Evaluación de objetivos disponible.' : ''}</p>
      {feedback && <p className="run-error" role="alert">{feedback}</p>}
      {assessment && <GoalResults {...assessment} id={`${id}-results`} />}
    </section>
  )
}

function GoalResults({ samples, targets, id }: { samples: GoalSample[]; targets: OperationalTargets; id: string }) {
  const criteria = [targets.maxWait !== null && `Espera ≤ ${formatNumber(targets.maxWait)} min`,
    targets.minCompleted !== null && `Completadas ≥ ${formatNumber(targets.minCompleted)}`].filter(Boolean).join(' y ')

  return (
    <div className="experiment-table" tabIndex={0} role="region" aria-labelledby={id}>
      <table role="table">
        <caption id={id}>{criteria}</caption>
        <thead role="rowgroup">
          <tr role="row"><th scope="col">Ejecución</th><th scope="col">Horizonte</th><th scope="col">Cumplen</th>
            <th scope="col">Incumplen</th><th scope="col">Indeterminadas</th><th scope="col">Proporción evaluable</th>
            <th scope="col">Intervalo del 95 %</th></tr>
        </thead>
        <tbody role="rowgroup">{samples.map(({ label, result, stochastic }) => {
          const { met, missed, unknown, proportion, interval } = evaluateOperationalTargets(result, targets, stochastic)
          const cells = [
            ['Horizonte', `${formatNumber(result.horizon_minutes)} min`], ['Cumplen', met], ['Incumplen', missed], ['Indeterminadas', unknown],
            ['Proporción evaluable', proportion === null ? 'Sin dato' : `${formatNumber(100 * proportion)} % (${met}/${met + missed})`],
            ['Intervalo del 95 %', interval ? `${formatNumber(100 * interval.lower)}–${formatNumber(100 * interval.upper)} %` : 'Sin intervalo'],
          ] as const
          return <tr role="row" key={label}>
            <th scope="row" role="rowheader">{label}</th>
            {cells.map(([name, value]) => (<td role="cell" key={name}>
              <span className="experiment-mobile-label" aria-hidden="true">{name}</span>{value}
            </td>))}
          </tr>
        })}</tbody>
      </table>
      <p className="experiment-note">La proporción excluye casos indeterminados. Wilson se usa a partir de 10 réplicas estocásticas evaluables y describe el experimento simulado.</p>
    </div>
  )
}
