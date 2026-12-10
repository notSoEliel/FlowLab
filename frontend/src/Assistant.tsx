import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowDown, ArrowUp, ArrowUpRight, FileCheck2, Sparkles } from 'lucide-react'
import { configurationChanges } from './configurationChanges'
import { DistributionFields, NumberField, SimulationParameterFields } from './fields'
import { formatNumber, fromSimulationRequest, limits, moveStation, toSimulationRequest, validateModelDraft } from './simulation'
import type { ModelDraft, StationDraft } from './simulation'
import { WorkspaceDialog } from './WorkspaceDialog'
import { workspaceApi, WorkspaceError } from './workspaceApi'
import type { AssistantExplanation, AssistantObservationReference, AssistantStatus } from './workspaceApi'
import './assistant.css'

const descriptionLimit = 2400
const exampleDescription = 'Modela una clínica ambulatoria durante 120 minutos con 8 réplicas y semilla 42. Llega una persona cada 6 minutos de forma constante, hasta 40 personas. Primero pasa por Recepción (2 recursos, servicio constante de 4 minutos), luego por Consulta (1 recurso, servicio exponencial con media de 8 minutos) y finalmente por Alta (1 recurso, servicio constante de 3 minutos).'

type Availability = AssistantStatus | 'loading' | 'unavailable'

export function useAssistantStatus() {
  const [availability, setAvailability] = useState<Availability>('loading')
  useEffect(() => {
    const controller = new AbortController()
    void workspaceApi.assistantStatus(controller.signal).then((status) => {
      if (!controller.signal.aborted) setAvailability(status)
    }).catch(() => {
      if (!controller.signal.aborted) setAvailability('unavailable')
    })
    return () => controller.abort()
  }, [])
  return availability
}

function availabilityMessage(availability: Availability) {
  if (availability === 'loading') return 'Consultando disponibilidad del asistente…'
  if (availability === 'unavailable') return 'No se pudo verificar la disponibilidad del asistente.'
  return availability.enabled ? '' : 'El asistente de IA está desactivado en esta instalación.'
}

const assistantErrors: Record<number, string> = {
  401: 'Tu sesión no está disponible. Vuelve a iniciar sesión para usar el asistente.',
  404: 'La ejecución guardada ya no está disponible.',
  409: 'La ejecución guardada tiene datos inconsistentes y no se puede explicar.',
  422: 'La solicitud no es válida. Revisa la descripción o la ejecución seleccionada.',
  429: 'El asistente está ocupado. Espera un momento y vuelve a intentar.',
  502: 'El asistente devolvió una respuesta no válida. Vuelve a intentar.',
  503: 'El asistente está desactivado o no disponible en este momento.',
  504: 'El asistente tardó demasiado. Vuelve a intentar.',
}

function assistantError(error: unknown) {
  if (error instanceof WorkspaceError) {
    return assistantErrors[error.status] ?? 'No se pudo completar la solicitud al asistente.'
  }
  return 'No se pudo completar la conexión con el asistente. Vuelve a intentar.'
}

function AssistantProvenance({ model, version }: { model: string; version: string }) {
  return <p className="assistant-provenance">Modelo {model} <span>Prompt {version}</span></p>
}

export function DraftStation({ station, index, total, update, move }: {
  station: StationDraft
  index: number
  total: number
  update: (station: StationDraft) => void
  move: (step: -1 | 1) => void
}) {
  const id = useId()
  return (
    <fieldset className="assistant-station">
      <legend>Estación {index + 1}</legend>
      <div className="assistant-station__fields">
        <div className="field">
          <label htmlFor={id}>Nombre de la estación</label>
          <input id={id} value={station.name} maxLength={160} required
            onChange={(event) => update({ ...station, name: event.target.value })} />
        </div>
        <NumberField label="Capacidad" unit="recursos" min={1} max={limits.capacity}
          value={station.capacity} onChange={(capacity) => update({ ...station, capacity })} />
        <DistributionFields label="Distribución de servicio" durationLabel="Tiempo de servicio" value={station.service}
          onChange={(service) => update({ ...station, service })} />
      </div>
      {total > 1 && (
        <div className="assistant-station__actions">
          <button className="button button--icon" type="button" disabled={index === 0}
            aria-label={`Mover estación ${index + 1} antes`} onClick={() => move(-1)}>
            <ArrowUp size={16} aria-hidden="true" />
          </button>
          <button className="button button--icon" type="button" disabled={index === total - 1}
            aria-label={`Mover estación ${index + 1} después`} onClick={() => move(1)}>
            <ArrowDown size={16} aria-hidden="true" />
          </button>
        </div>
      )}
    </fieldset>
  )
}

type DraftResponse =
  | { type: 'review'; draft: ModelDraft; model: string; version: string }
  | { type: 'clarify'; text: string; model: string; version: string }

function DraftChanges({ baseline, proposed }: { baseline: ModelDraft; proposed: ModelDraft }) {
  const id = useId()
  const current = validateModelDraft(baseline)
  const candidate = validateModelDraft(proposed)
  const changes = current.request && candidate.request ? configurationChanges(current.request, candidate.request) : null
  if (changes && baseline.name.trim() !== proposed.name.trim()) {
    changes.unshift({ key: 'process-name', label: 'Nombre del proceso', baseline: baseline.name.trim(), alternative: proposed.name.trim() })
  }

  return (
    <section className="assistant-changes" aria-labelledby={id}>
      <h4 id={id}>Cambios frente al borrador actual</h4>
      {!current.request && <p><strong>Borrador actual incompleto.</strong> {current.issues[0]?.message} Puedes seguir revisando la propuesta.</p>}
      {!candidate.request && <p><strong>Borrador propuesto incompleto.</strong> {candidate.issues[0]?.message}</p>}
      {changes && (changes.length === 0 ? <p>Los parámetros coinciden con los del editor.</p> : (
        <table>
          <caption className="sr-only">Diferencias del borrador</caption>
          <thead><tr><th scope="col">Ajuste</th><th scope="col">Actual</th><th scope="col">Propuesto</th></tr></thead>
          <tbody>
            {changes.map(({ key, label, baseline, alternative }) => (
              <tr key={key}><th scope="row">{label}</th><td>{baseline}</td><td>{alternative}</td></tr>
            ))}
          </tbody>
        </table>
      ))}
    </section>
  )
}

export function AssistantDraftDialog({ availability, signedIn, editorName, baselineDraft, onClose, onApply }: {
  availability: Availability
  signedIn: boolean
  editorName: string
  baselineDraft: ModelDraft
  onClose: () => void
  onApply: (draft: ModelDraft) => void
}) {
  const id = useId()
  const [description, setDescription] = useState('')
  const [response, setResponse] = useState<DraftResponse | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [reviewError, setReviewError] = useState('')
  const textarea = useRef<HTMLTextAreaElement>(null)
  const responseHeading = useRef<HTMLHeadingElement>(null)
  const request = useRef<AbortController | null>(null)
  const available = signedIn && typeof availability === 'object' && availability.enabled
  const responseType = response?.type

  useEffect(() => () => request.current?.abort(), [])

  useEffect(() => {
    if (responseType) responseHeading.current?.focus()
  }, [responseType])

  function editDescription(value: string) {
    setDescription(value)
    setError('')
    if (response?.type === 'review') setResponse(null)
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!available || !description.trim() || request.current) return
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setError('')
    setReviewError('')
    setResponse(null)
    try {
      const outcome = await workspaceApi.draftWithAssistant(description.trim(), controller.signal)
      if (controller.signal.aborted) return
      const provenance = { model: outcome.model, version: outcome.prompt_version }
      setResponse(outcome.config
        ? { type: 'review', draft: fromSimulationRequest(editorName || 'Proceso propuesto', outcome.config), ...provenance }
        : { type: 'clarify', text: outcome.clarification, ...provenance })
    } catch (problem) {
      if (!controller.signal.aborted) setError(assistantError(problem))
    } finally {
      if (request.current === controller) request.current = null
      if (!controller.signal.aborted) setPending(false)
    }
  }

  function editReview(values: Partial<ModelDraft>) {
    if (response?.type !== 'review') return
    setReviewError('')
    setResponse({ ...response, draft: { ...response.draft, ...values } })
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (response?.type !== 'review') return
    try {
      const request = toSimulationRequest(response.draft)
      const validated = fromSimulationRequest(response.draft.name.trim(), request)
      event.currentTarget.closest('dialog')?.close()
      onApply(validated)
    } catch (problem) {
      setReviewError(problem instanceof Error ? problem.message : 'Revisa los parámetros del borrador.')
    }
  }

  return (
    <WorkspaceDialog title="Generar borrador con IA" className="assistant-dialog" onClose={onClose}>
      <div className="assistant-dialog__content">
        {!available ? (
          <p role="status">
            {signedIn ? availabilityMessage(availability) : 'Inicia sesión desde la barra superior para generar un borrador.'}
          </p>
        ) : (
          <form className="assistant-prompt" onSubmit={(event) => { void generate(event) }}>
            <div className="field">
              <label htmlFor={id}>Descripción del proceso</label>
              <p id={`${id}-hint`}>Incluye horizonte, semilla, réplicas, llegadas y las estaciones en orden con sus tiempos y recursos.</p>
              <textarea id={id} ref={textarea} rows={4} maxLength={descriptionLimit} required data-initial-focus
                autoComplete="off" aria-describedby={`${id}-hint ${id}-count`} value={description} readOnly={pending}
                onChange={(event) => editDescription(event.currentTarget.value)} />
            </div>
            <div className="assistant-prompt__footer">
              <small id={`${id}-count`}>{description.length} de {descriptionLimit} caracteres</small>
              <div className="assistant-actions">
                <button type="button" className="button button--text" disabled={pending} onClick={() => {
                  editDescription(exampleDescription)
                  textarea.current?.focus()
                }}>Usar descripción de ejemplo</button>
                <button type="submit" className="button button--primary" disabled={pending || !description.trim()}>
                  <Sparkles size={16} aria-hidden="true" />
                  {pending ? 'Generando…' : 'Generar borrador'}
                </button>
              </div>
            </div>
          </form>
        )}
        <p className="assistant-status" role="status">
          {pending && 'Preparando la propuesta. Puedes cerrar esta ventana para cancelar.'}
        </p>
        <p className="assistant-error" role="alert">{error}</p>
        {response?.type === 'clarify' && (
          <section className="assistant-clarification" aria-labelledby={`${id}-response`}>
            <h3 ref={responseHeading} tabIndex={-1} id={`${id}-response`}>Faltan datos del proceso</h3>
            <p>{response.text}</p>
            <AssistantProvenance model={response.model} version={response.version} />
          </section>
        )}
        {response?.type === 'review' && (
          <form className="assistant-review" aria-labelledby={`${id}-response`} onSubmit={apply}>
            <div className="assistant-review__heading">
              <div className="section-icon"><FileCheck2 size={18} aria-hidden="true" /></div>
              <div>
                <h3 ref={responseHeading} tabIndex={-1} id={`${id}-response`}>Borrador propuesto</h3>
                <p>Revisa los valores antes de reemplazar el borrador actual del editor.</p>
              </div>
            </div>
            <div className="field assistant-review__title">
              <label htmlFor={`${id}-name`}>Nombre del proceso</label>
              <input id={`${id}-name`} value={response.draft.name} maxLength={100} required
                onChange={(event) => editReview({ name: event.currentTarget.value })} />
            </div>
            <SimulationParameterFields draft={response.draft} update={editReview} />
            <ol className="assistant-review__stations" aria-label="Estaciones del proceso">
              {response.draft.stations.map((station, index, stations) => (
                <li key={station.id}>
                  <DraftStation station={station} index={index} total={stations.length}
                    update={(updated) => editReview({ stations: stations.map((item) => item.id === station.id ? updated : item) })}
                    move={(step) => editReview({ stations: moveStation(stations, station.id, step) })} />
                </li>
              ))}
            </ol>
            <DraftChanges baseline={baselineDraft} proposed={response.draft} />
            <p role="alert" className="assistant-error">{reviewError}</p>
            <div className="assistant-review__footer">
              <AssistantProvenance model={response.model} version={response.version} />
              <button type="submit" className="button button--primary">Aplicar borrador al editor</button>
              <p>Después puedes ajustar, guardar o ejecutar el proceso desde el editor.</p>
            </div>
          </form>
        )}
      </div>
    </WorkspaceDialog>
  )
}

export function AssistantRunExplanation({ availability, projectId, runId, disabled, onOpenObservation }: {
  availability: Availability
  projectId: string
  runId: string
  disabled: boolean
  onOpenObservation?: (reference: AssistantObservationReference) => void
}) {
  const headingId = useId()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [explanation, setExplanation] = useState<AssistantExplanation | null>(null)
  const request = useRef<AbortController | null>(null)
  const unavailable = availabilityMessage(availability)

  useEffect(() => () => request.current?.abort(), [])

  async function explain() {
    if (unavailable || disabled || request.current) return
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setError('')
    setExplanation(null)
    try {
      const outcome = await workspaceApi.explainRun(projectId, runId, controller.signal)
      if (!controller.signal.aborted) setExplanation(outcome)
    } catch (problem) {
      if (!controller.signal.aborted) setError(assistantError(problem))
    } finally {
      if (request.current === controller) request.current = null
      if (!controller.signal.aborted) setPending(false)
    }
  }

  return (
    <section className="assistant-explanation" aria-labelledby={headingId}>
      <div className="assistant-explanation__heading">
        <div className="section-icon"><Sparkles size={18} aria-hidden="true" /></div>
        <h3 id={headingId}>Explicación de la ejecución</h3>
        <button type="button" className="button button--secondary" disabled={disabled || Boolean(unavailable)}
          aria-disabled={pending || undefined} onClick={() => { void explain() }}>
          {explanation ? 'Actualizar explicación' : 'Explicar ejecución con IA'}
        </button>
      </div>
      <p className="assistant-status" role="status">
        {unavailable || (pending ? 'Preparando la explicación…' : explanation && <span className="sr-only">Explicación disponible.</span>)}
      </p>
      <p className="assistant-error" role="alert">{error}</p>
      {explanation && (
        <div className="assistant-explanation__report">
          <section>
            <h4>Observaciones calculadas</h4>
            <dl className="assistant-observations">
              {explanation.observations.map(({ label, value, unit, reference }, index) => (
                <div key={`${label}-${index}`}>
                  <dt>{reference && onOpenObservation ? (
                    <button type="button" className="assistant-observations__link" onClick={() => onOpenObservation(reference)}>
                      {label} <ArrowUpRight size={13} aria-hidden="true" />
                    </button>
                  ) : label}</dt>
                  <dd>{formatNumber(value)} {unit}</dd>
                  {reference?.station_id && <dd className="assistant-observations__scope">Resumen de la estación en la ejecución. El inspector permite ver una réplica.</dd>}
                </div>
              ))}
            </dl>
          </section>
          <section>
            <h4>Inferencias</h4>
            <p>{explanation.inference ?? 'No hay una interpretación para estas observaciones.'}</p>
          </section>
          <section>
            <h4>Propuestas pendientes de simular</h4>
            {explanation.proposals.length ? (
              <ul className="assistant-proposals">
                {explanation.proposals.map(({ label, detail }, index) => (
                  <li key={`${label}-${index}`}><strong>{label}</strong><p>{detail}</p></li>
                ))}
              </ul>
            ) : <p>No se propusieron cambios para esta ejecución.</p>}
          </section>
          <AssistantProvenance model={explanation.model} version={explanation.prompt_version} />
        </div>
      )}
    </section>
  )
}
