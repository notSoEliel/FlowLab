import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ChevronDown, GitCompareArrows, RefreshCw } from 'lucide-react'
import { ComparisonReport } from './ComparisonReport'
import { formatRunDate } from './simulation'
import { workspaceApi, WorkspaceError } from './workspaceApi'
import type { RunChoice, RunComparisonResult } from './workspaceApi'
import './comparison.css'

type ComparisonProps = {
  projectId: string
  revision: number
  disabled: boolean
  onSessionExpired: () => void
}

type RunList = {
  key: string
  runs: RunChoice[]
  before?: string
  loadingEarlier?: boolean
  error?: string
}

type ComparisonState =
  | { key: string; status: 'loading' }
  | { key: string; status: 'error'; message: string }
  | { key: string; status: 'ready'; result: RunComparisonResult }

const pageSize = 100
const optionLabel = (run: RunChoice) =>
  `${run.scenario_name} · ${formatRunDate(run.created_at)} · ${run.id.slice(0, 8)}`

function earlierCursor(page: RunChoice[]) {
  return page.length === pageSize ? page.at(-1)?.id : undefined
}

function messageFor(error: unknown) {
  if (error instanceof WorkspaceError) {
    if (error.status === 404) return 'La ejecución o el proyecto ya no están disponibles. Actualiza la lista de ejecuciones.'
    if (error.status === 409) return 'No se pueden comparar estas ejecuciones guardadas. Elige otra pareja.'
  }
  return error instanceof Error ? error.message : 'No se pudo completar la solicitud. Vuelve a intentar.'
}

function ComparisonPanel({ projectId, revision, disabled, onSessionExpired }: ComparisonProps) {
  const formId = useId()
  const [refresh, setRefresh] = useState(0)
  const [list, setList] = useState<RunList | null>(null)
  const [baselineId, setBaselineId] = useState('')
  const [alternativeId, setAlternativeId] = useState('')
  const [comparison, setComparison] = useState<ComparisonState | null>(null)
  const pageRequest = useRef<AbortController | null>(null)
  const comparisonRequest = useRef<AbortController | null>(null)
  const key = `${revision}:${refresh}`
  const activeList = list?.key === key ? list : null
  const comparisonKey = `${key}:${baselineId}:${alternativeId}`
  const activeComparison = comparison?.key === comparisonKey ? comparison : null
  const currentRuns = activeList?.runs ?? []
  const validBaseline = currentRuns.some((run) => run.id === baselineId) ? baselineId : ''
  const validAlternative = currentRuns.some((run) => run.id === alternativeId) ? alternativeId : ''
  const expireSession = useEffectEvent(onSessionExpired)

  useEffect(() => {
    const request = new AbortController()
    void workspaceApi.listProjectRuns(projectId, request.signal).then((runs) => {
      if (!request.signal.aborted) setList({ key, runs, before: earlierCursor(runs) })
    }).catch((error: unknown) => {
      if (request.signal.aborted) return
      if (error instanceof WorkspaceError && error.status === 401) expireSession()
      else setList({ key, runs: [], error: messageFor(error) })
    })

    return () => {
      request.abort()
      pageRequest.current?.abort()
      pageRequest.current = null
      comparisonRequest.current?.abort()
      comparisonRequest.current = null
    }
  }, [key, projectId])

  function clearComparison() {
    comparisonRequest.current?.abort()
    comparisonRequest.current = null
    setComparison(null)
  }

  function refreshList() {
    clearComparison()
    setBaselineId('')
    setAlternativeId('')
    setRefresh((previous) => previous + 1)
  }

  async function loadEarlier() {
    if (!activeList?.before || pageRequest.current) return
    const request = new AbortController()
    pageRequest.current = request
    setList({ ...activeList, loadingEarlier: true, error: undefined })
    try {
      const page = await workspaceApi.listProjectRuns(projectId, request.signal, activeList.before)
      if (request.signal.aborted) return
      const loaded = new Set(activeList.runs.map((run) => run.id))
      setList({ key, runs: [...activeList.runs, ...page.filter((run) => !loaded.has(run.id))], before: earlierCursor(page) })
    } catch (error) {
      if (request.signal.aborted) return
      if (error instanceof WorkspaceError && error.status === 401) onSessionExpired()
      else setList({ ...activeList, error: messageFor(error) })
    } finally {
      if (pageRequest.current === request) pageRequest.current = null
    }
  }

  async function compare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!validBaseline || !validAlternative || validBaseline === validAlternative || comparisonRequest.current) return
    const request = new AbortController()
    comparisonRequest.current = request
    setComparison({ key: comparisonKey, status: 'loading' })
    try {
      const result = await workspaceApi.compareRuns(projectId, validBaseline, validAlternative, request.signal)
      if (!request.signal.aborted) setComparison({ key: comparisonKey, status: 'ready', result })
    } catch (error) {
      if (request.signal.aborted) return
      if (error instanceof WorkspaceError && error.status === 401) onSessionExpired()
      else setComparison({ key: comparisonKey, status: 'error', message: messageFor(error) })
    } finally {
      if (comparisonRequest.current === request) comparisonRequest.current = null
    }
  }

  const waiting = activeComparison?.status === 'loading'
  const labelBase = `${formId}-baseline`
  const labelAlternative = `${formId}-alternative`

  return (
    <div className="comparison-panel">
      <form className="comparison-form" onSubmit={(event) => { void compare(event) }}>
        <div className="comparison-pickers">
          <div className="field">
            <label htmlFor={labelBase}>Ejecución base</label>
            <select id={labelBase} disabled={disabled || !currentRuns.length} value={validBaseline}
              onChange={(event) => {
                clearComparison()
                setBaselineId(event.currentTarget.value)
              }}>
              <option value="">Elige la base</option>
              {currentRuns.map((run) => (
                <option key={run.id} value={run.id} disabled={run.id === validAlternative}>{optionLabel(run)}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor={labelAlternative}>Ejecución alternativa</label>
            <select id={labelAlternative} disabled={disabled || !currentRuns.length} value={validAlternative}
              onChange={(event) => {
                clearComparison()
                setAlternativeId(event.currentTarget.value)
              }}>
              <option value="">Elige la alternativa</option>
              {currentRuns.map((run) => (
                <option key={run.id} value={run.id} disabled={run.id === validBaseline}>{optionLabel(run)}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="comparison-actions">
          <button type="submit" className="button button--primary"
            disabled={disabled || waiting || !validBaseline || !validAlternative}>
            Comparar ejecuciones
          </button>
          <button type="button" className="button button--text" disabled={disabled || !activeList} onClick={refreshList}>
            <RefreshCw size={15} aria-hidden="true" /> Actualizar ejecuciones
          </button>
          {activeList?.before ? (
            <button type="button" className="button button--text"
              disabled={disabled || activeList.loadingEarlier} onClick={() => { void loadEarlier() }}>
              Cargar ejecuciones anteriores
            </button>
          ) : null}
        </div>
      </form>
      <p role="status" className="comparison-status">
        {!activeList ? 'Cargando ejecuciones…'
          : activeList.loadingEarlier ? 'Cargando ejecuciones anteriores…'
            : waiting ? 'Comparando ejecuciones…'
              : activeComparison?.status === 'ready' ? <span className="sr-only">Comparación disponible.</span>
                : !activeList.error && currentRuns.length < 2 ? 'Guarda al menos dos ejecuciones en este proyecto para compararlas.'
                  : null}
      </p>
      <p role="alert" className="comparison-status workspace-alert">
        {activeComparison?.status === 'error' ? activeComparison.message : activeList?.error}
      </p>
      {activeComparison?.status === 'ready' && <ComparisonReport result={activeComparison.result} />}
    </div>
  )
}

export function RunComparison(props: ComparisonProps) {
  const [open, setOpen] = useState(false)
  const id = useId()

  return (
    <div className="run-comparison">
      <div className="comparison-trigger">
        <button type="button" className="button button--secondary" aria-expanded={open} aria-controls={id}
          disabled={props.disabled} onClick={() => setOpen((previous) => !previous)}>
          <GitCompareArrows size={17} aria-hidden="true" />
          Comparar escenarios
          <ChevronDown className="comparison-chevron" size={16} aria-hidden="true" />
        </button>
      </div>
      <div id={id} hidden={!open}>
        {open && <ComparisonPanel {...props} />}
      </div>
    </div>
  )
}
