import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { formatNumber, limits, matchesSavedModel, runSimulation, validateModelDraft } from './simulation'
import type { ModelDraft, SimulationRequest, SimulationResult } from './simulation'
import { type Scenario, WorkspaceError, workspaceApi } from './workspaceApi'
import './experiments.css'

type Trial = {
  source: SimulationRequest
  candidate: SimulationRequest
  stationName: string
  baseCapacity: number
  trialCapacity: number
  baseline: SimulationResult
  alternative: SimulationResult
  savedVersion?: string
  name: string
}

export default function EditorCapacityTrial({ draft, selectedId, projectId, saved, onSave, onExpired }: {
  draft: ModelDraft
  selectedId: string
  projectId?: string
  saved?: Scenario
  onSave?: (name: string, config: SimulationRequest) => Promise<boolean>
  onExpired: () => void
}) {
  const id = useId()
  const [chosen, setChosen] = useState(selectedId)
  const [trial, setTrial] = useState<Trial | null>(null)
  const [pending, setPending] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savedCopy, setSavedCopy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const request = useRef<AbortController | null>(null)
  const compareButton = useRef<HTMLButtonElement>(null)
  const savingRequest = useRef(false)
  const station = draft.stations.find(({ id }) => id === chosen) ?? draft.stations[0]

  useEffect(() => () => request.current?.abort(), [])

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!station || request.current || savingRequest.current) return
    const validation = validateModelDraft(draft)
    if (!validation.request) {
      setFeedback(validation.issues[0]?.message ?? 'Completa la configuración del editor.')
      return
    }
    const source = validation.request
    const trialCapacity = Number(new FormData(event.currentTarget).get('capacity'))
    const baseCapacity = Number(station.capacity)
    if (!Number.isInteger(trialCapacity) || trialCapacity < 1 || trialCapacity > limits.capacity || trialCapacity === baseCapacity) {
      setFeedback('Elige una capacidad entera diferente de la actual, entre 1 y 64 recursos.')
      return
    }
    if (source.arrivals.interval && 2 * source.arrivals.limit * source.stations.length * source.replications > limits.visits) {
      setFeedback('Las dos ejecuciones superarían 100 000 visitas posibles. Reduce las llegadas o las réplicas y vuelve a intentar.')
      return
    }
    const candidate = { ...source, stations: source.stations.map((entry) => entry.id === station.id ? { ...entry, capacity: trialCapacity } : entry) }
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setSavedCopy(false)
    setFeedback('')
    setTrial(null)
    try {
      const sourceMatchesSaved = saved?.scenario_version_id && matchesSavedModel({ ...draft, name: saved.name }, saved.name, saved.config)
      let baseline: SimulationResult
      let alternative: SimulationResult
      let savedVersion: string | undefined

      if (sourceMatchesSaved && projectId && saved) {
        const comparison = await workspaceApi.sweepCapacity(projectId, saved.id, station.id, [baseCapacity, trialCapacity], controller.signal)
        const first = comparison.variants.find(({ capacity }) => capacity === baseCapacity)
        const second = comparison.variants.find(({ capacity }) => capacity === trialCapacity)
        if (comparison.scenario_version_id !== saved.scenario_version_id || comparison.station_id !== station.id || !first || !second) {
          throw new Error('La versión guardada cambió. Vuelve a abrir el escenario e inténtalo de nuevo.')
        }
        baseline = first.result
        alternative = second.result
        savedVersion = comparison.scenario_version_id
      } else {
        [baseline, alternative] = await Promise.all([runSimulation(source, controller.signal), runSimulation(candidate, controller.signal)])
      }
      if (!controller.signal.aborted) setTrial({ source, candidate, baseline, alternative, baseCapacity, trialCapacity, savedVersion,
        stationName: station.name.trim(), name: draft.name.trim() })
    } catch (error) {
      if (controller.signal.aborted) return
      controller.abort()
      if (error instanceof WorkspaceError && error.status === 401) onExpired()
      else setFeedback(error instanceof Error ? error.message : 'No se pudo completar la prueba de capacidad.')
    } finally {
      if (request.current === controller) {
        request.current = null
        setPending(false)
      }
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!onSave || !trial || savingRequest.current || savedCopy) return
    const name = String(new FormData(event.currentTarget).get('name') ?? '').trim()
    if (!name) {
      setFeedback('Escribe un nombre para la alternativa.')
      return
    }
    savingRequest.current = true
    setSaving(true)
    setFeedback('')
    try {
      if (await onSave(name, trial.candidate)) setSavedCopy(true)
      else setFeedback('No se pudo guardar la alternativa. Comprueba tu proyecto y vuelve a intentar.')
    } finally {
      savingRequest.current = false
      setSaving(false)
    }
  }

  if (!station) return null
  const latest = trial ? validateModelDraft(draft).request : null
  const stale = trial && (trial.name !== draft.name.trim() || JSON.stringify(latest) !== JSON.stringify(trial.source))
  return (
    <section className="capacity-study editor-trial" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>Prueba temporal de capacidad</h3>
      <p>Compara una capacidad nueva con la del modelo actual. Las dos ejecuciones usan los mismos parámetros y semillas.</p>
      <form className="experiment-form" onSubmit={(event) => void run(event)}>
        <div className="field">
          <label htmlFor={`${id}-station`}>Estación de la prueba</label>
          <select id={`${id}-station`} value={station.id} onChange={(event) => setChosen(event.currentTarget.value)} disabled={pending || saving}>
            {draft.stations.map(({ id, name }, index) => <option key={id} value={id}>{index + 1}. {name.trim() || 'Sin nombre'}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-capacity`}>Capacidad de prueba (recursos)</label>
          <input key={station.id} id={`${id}-capacity`} name="capacity" type="number" min="1" max={limits.capacity} step="1" required
            defaultValue={Number(station.capacity) === limits.capacity ? limits.capacity - 1 : Math.max(1, Number(station.capacity) + 1)} disabled={pending || saving} />
        </div>
        <button ref={compareButton} type="submit" className="button button--primary" aria-disabled={pending || saving || undefined}>Comparar capacidad</button>
      </form>
      <p role="status">{pending ? 'Comparando las dos configuraciones con SimPy…' : savedCopy ? 'Alternativa guardada en la lista de escenarios.' : trial ? 'Comparación disponible.' : ''}</p>
      {feedback && <p className="run-error" role="alert">{feedback}</p>}
      {trial && <>
        <TrialResults trial={trial} stale={Boolean(stale)} />
        {onSave && !savedCopy && <form className="experiment-form editor-trial__save" onSubmit={(event) => void save(event)}>
          <div className="field">
            <label htmlFor={`${id}-name`}>Nombre de la alternativa probada</label>
            <input id={`${id}-name`} name="name" required maxLength={100} defaultValue={`${trial.name} · ${trial.trialCapacity} recursos`.slice(0, 100)} disabled={saving} />
          </div>
          <button type="submit" className="button button--secondary" aria-disabled={saving || undefined}>Guardar prueba como alternativa</button>
        </form>}
        <button type="button" className="button button--text" disabled={saving} onClick={() => {
          setTrial(null)
          setFeedback('')
          compareButton.current?.focus()
        }}>Cerrar comparación temporal</button>
      </>}
    </section>
  )
}

function TrialResults({ trial, stale }: { trial: Trial; stale: boolean }) {
  const base = trial.baseline.summary
  const candidate = trial.alternative.summary
  const rows = [
    { label: 'Espera media', unit: 'min', baseline: base.mean_wait_minutes, alternative: candidate.mean_wait_minutes },
    { label: 'Completadas', unit: 'ent.', baseline: base.completed_mean, alternative: candidate.completed_mean },
    { label: 'Rendimiento', unit: 'ent./h', baseline: base.throughput_mean_per_hour, alternative: candidate.throughput_mean_per_hour },
  ]
  const reading = (value: number | null, unit: string) => value === null ? 'Sin dato' : `${formatNumber(value)} ${unit}`
  return (
    <div className="editor-trial__results">
      <p>{trial.stationName} pasó de {trial.baseCapacity} a {trial.trialCapacity} recursos en la prueba.</p>
      <table>
        <caption className="sr-only">Comparación temporal de {trial.stationName}</caption>
        <thead><tr><th scope="col">Indicador</th><th scope="col">Modelo base</th><th scope="col">Prueba</th></tr></thead>
        <tbody>{rows.map(({ label, unit, baseline, alternative }) => <tr key={label}>
          <th scope="row">{label}</th><td>{reading(baseline, unit)}</td><td>{reading(alternative, unit)}</td>
        </tr>)}</tbody>
      </table>
      <p className="experiment-note">{formatNumber(trial.source.horizon_minutes)} min de horizonte, {trial.source.replications} {trial.source.replications === 1 ? 'réplica' : 'réplicas'} y semilla inicial {trial.source.seed}. Base de {trial.savedVersion ? 'la versión guardada' : 'la edición del editor'}.</p>
      {stale && <p className="experiment-note">El modelo cambió después de la prueba. Las cifras corresponden a la configuración anterior de {trial.name}.</p>}
    </div>
  )
}
