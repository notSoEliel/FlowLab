import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Bookmark, ClipboardCheck } from 'lucide-react'
import { ComparisonReport } from './ComparisonReport'
import { PrivateQueueComparison } from './PrivateQueueComparison'
import { decisionPath } from './comparisonSelection'
import { projectPath, RouteLink, runPath } from './navigation'
import { formatRunDate } from './simulation'
import { workspaceApi, WorkspaceError } from './workspaceApi'
import type { DecisionCard, DecisionSummary, RunComparisonResult } from './workspaceApi'
import './decision-cards.css'

export function ProjectDecisions({ projectId, navigate, onExpired }: { projectId: string; navigate: (href: string) => void; onExpired: () => void }) {
  const id = useId()
  const [outcome, setOutcome] = useState<{ value?: DecisionSummary; error?: string } | null>(null)
  const [retry, setRetry] = useState(0)
  const expire = useEffectEvent(onExpired)
  useEffect(() => {
    const request = new AbortController()
    void workspaceApi.getDecisionSummary(projectId, request.signal).then((value) => {
      if (!request.signal.aborted) setOutcome({ value })
    }).catch((error: unknown) => {
      if (request.signal.aborted) return
      if (error instanceof WorkspaceError && error.status === 401) expire()
      else setOutcome({ error: 'No se pudo consultar la actividad del proyecto.' })
    })
    return () => request.abort()
  }, [projectId, retry])

  const recent = outcome?.value?.latest_run
  const pinned = outcome?.value?.pinned
  return <section className="project-decisions" aria-labelledby={id}>
    <h5 id={id}>Actividad del proyecto</h5>
    {!outcome ? <p role="status">Cargando actividad…</p> : outcome.error ? <>
      <p role="alert">{outcome.error}</p>
      <button className="button button--text" type="button" onClick={() => { setOutcome(null); setRetry((count) => count + 1) }}>Reintentar</button>
    </> : <>
      {recent ? <div className="project-decisions__activity">
        <span>Última ejecución</span>
        <RouteLink href={runPath(projectId, recent.scenario_id, recent.id)} navigate={navigate}>{recent.scenario_name}</RouteLink>
        <small>{formatRunDate(recent.created_at)}</small>
        {outcome.value?.latest_run_is_current === false && <p>El modelo cambió después de esta ejecución.</p>}
      </div> : <p>Todavía no hay ejecuciones guardadas.</p>}
      {pinned ? <div className="project-decisions__activity">
        <span><Bookmark size={14} aria-hidden="true" /> Ficha fijada</span>
        <RouteLink href={decisionPath(projectId, pinned.id)} navigate={navigate}>{pinned.title}</RouteLink>
        {(!pinned.baseline_run_id || !pinned.alternative_run_id) && <small>Falta una ejecución de la ficha.</small>}
      </div> : recent && <p>Fija una ficha de decisión desde <RouteLink href={projectPath('compare', projectId)} navigate={navigate}>Comparar</RouteLink>.</p>}
    </>}
  </section>
}

export function DecisionComposer({ projectId, comparison, navigate, onExpired }: {
  projectId: string; comparison: RunComparisonResult; navigate: (href: string) => void; onExpired: () => void
}) {
  const id = useId()
  const [card, setCard] = useState<DecisionCard | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current || card) return
    const fields = new FormData(event.currentTarget)
    const title = String(fields.get('title') ?? '').trim()
    if (!title) {
      setError('Escribe un título para la ficha.')
      return
    }
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setError('')
    try {
      const created = await workspaceApi.createDecision(projectId, { title, conclusion: String(fields.get('conclusion') ?? '').trim(),
        pin: fields.has('pin'), baseline_run_id: comparison.baseline.id, alternative_run_id: comparison.alternative.id }, controller.signal)
      if (!controller.signal.aborted) setCard(created)
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof WorkspaceError && error.status === 401) onExpired()
      else setError(error instanceof Error ? error.message : 'No se pudo guardar la ficha.')
    } finally {
      request.current = null
      if (!controller.signal.aborted) setPending(false)
    }
  }

  return <details className="decision-composer">
    <summary><ClipboardCheck size={17} aria-hidden="true" /> Guardar ficha de decisión</summary>
    {card ? <p role="status">Ficha guardada. <RouteLink href={decisionPath(projectId, card.id)} navigate={navigate}>Abrir ficha</RouteLink></p> : (
      <form onSubmit={(event) => void save(event)}>
        <div className="field"><label htmlFor={`${id}-title`}>Título de la ficha</label><input id={`${id}-title`} name="title" maxLength={100} required disabled={pending} /></div>
        <div className="field"><label htmlFor={`${id}-note`}>Conclusión (opcional)</label><textarea id={`${id}-note`} name="conclusion" maxLength={600} rows={3} disabled={pending} /></div>
        <label className="decision-composer__pin"><input type="checkbox" name="pin" disabled={pending} /> Fijar en el proyecto</label>
        <button type="submit" className="button button--primary" disabled={pending}>{pending ? 'Guardando…' : 'Guardar ficha'}</button>
        {error && <p role="alert" className="run-error">{error}</p>}
      </form>
    )}
  </details>
}

export function DecisionDetail({ projectId, projectName, cardId, onExpired, navigate }: {
  projectId: string; projectName: string; cardId: string; onExpired: () => void; navigate: (href: string) => void
}) {
  const [card, setCard] = useState<DecisionCard | null>(null)
  const [comparison, setComparison] = useState<RunComparisonResult | null>(null)
  const [error, setError] = useState('')
  const [pinning, setPinning] = useState(false)
  const pinRequest = useRef<AbortController | null>(null)
  const expire = useEffectEvent(onExpired)
  useEffect(() => {
    const request = new AbortController()
    async function load() {
      try {
        const decision = await workspaceApi.getDecision(projectId, cardId, request.signal)
        if (request.signal.aborted) return
        setCard(decision)
        if (!decision.baseline_run_id || !decision.alternative_run_id) return
        const result = await workspaceApi.compareRuns(projectId, decision.baseline_run_id, decision.alternative_run_id, request.signal)
        if (!request.signal.aborted) setComparison(result)
      } catch (error) {
        if (request.signal.aborted) return
        if (error instanceof WorkspaceError && error.status === 401) expire()
        else setError(error instanceof Error ? error.message : 'No se pudo abrir la ficha.')
      }
    }
    void load()
    return () => { request.abort(); pinRequest.current?.abort() }
  }, [projectId, cardId])

  async function pin() {
    if (pinRequest.current || !card || card.pinned) return
    const request = new AbortController()
    pinRequest.current = request
    setPinning(true)
    setError('')
    try {
      const updated = await workspaceApi.pinDecision(projectId, card.id, request.signal)
      if (!request.signal.aborted) setCard(updated)
    } catch (error) {
      if (request.signal.aborted) return
      if (error instanceof WorkspaceError && error.status === 401) onExpired()
      else setError(error instanceof Error ? error.message : 'No se pudo fijar la ficha.')
    } finally {
      pinRequest.current = null
      if (!request.signal.aborted) setPinning(false)
    }
  }

  return <div className="decision-detail">
    <div className="decision-detail__actions">
      <RouteLink href={projectPath('compare', projectId)} navigate={navigate}>Volver al comparador</RouteLink>
      {card && !card.pinned && <button type="button" className="button button--secondary" disabled={pinning} onClick={() => void pin()}><Bookmark size={16} aria-hidden="true" /> Fijar en el proyecto</button>}
      {card?.pinned && <span role="status">Ficha fijada</span>}
    </div>
    {error && <p role="alert" className="run-error">{error}</p>}
    {!error && !card && <p role="status">Cargando ficha de decisión…</p>}
    {card && !comparison && <>
      <DecisionNote card={card} />
      {(!card.baseline_run_id || !card.alternative_run_id)
        ? <p>Una de las ejecuciones originales ya no está disponible. Se conserva la conclusión registrada.</p>
        : !error && <p role="status">Recuperando las dos ejecuciones…</p>}
    </>}
    {card && comparison && <ComparisonReport result={comparison} projectName={projectName} decision={<DecisionNote card={card} />}>
      <PrivateQueueComparison result={comparison} projectId={projectId} disabled={false} onSessionExpired={onExpired} />
    </ComparisonReport>}
  </div>
}

function DecisionNote({ card }: { card: DecisionCard }) {
  return <section className="decision-note">
    <h4>{card.title}</h4>
    <p className="decision-note__date">Decisión registrada el {formatRunDate(card.created_at)}</p>
    {card.conclusion && <p className="decision-note__content">{card.conclusion}</p>}
  </section>
}
