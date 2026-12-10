import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { RefreshCw } from 'lucide-react'
import { ComparisonReport } from './ComparisonReport'
import { PrivateQueueComparison } from './PrivateQueueComparison'
import { DecisionComposer, DecisionDetail } from './DecisionCards'
import { OperationalGoals } from './OperationalGoalPanel'
import { isStochastic } from './operationalGoals'
import { decisionFromSearch, parseComparisonSelection, setComparisonRun } from './comparisonSelection'
import type { ComparisonSelection } from './comparisonSelection'
import { formatRunDate } from './simulation'
import { workspaceApi, WorkspaceError } from './workspaceApi'
import type { RunChoice, RunComparisonResult } from './workspaceApi'
import './comparison.css'

type ComparisonProps = {
  projectId: string
  projectName: string
  revision: number
  disabled: boolean
  search: string
  navigateSelection: (selection: ComparisonSelection, options?: { replace?: boolean }) => void
  onSessionExpired: () => void
  navigate: (href: string) => void
}

type RunList = {
  key: string
  runs: RunChoice[]
  before?: string
  loadingEarlier?: boolean
  error?: string
}

type RunLookup = { key: string; runs: RunChoice[] }
type SelectionMessage = { key: string; message: string }

type ComparisonState =
  | { key: string; status: 'loading' }
  | { key: string; status: 'error'; message: string }
  | { key: string; status: 'ready'; result: RunComparisonResult }

const pageSize = 100
const emptySelection: ComparisonSelection = { baselineId: '', alternativeId: '' }
const invalidSelectionMessage = 'El enlace de comparación no es válido. Elige las ejecuciones para continuar.'
const unavailableSelectionMessage = 'La selección del enlace ya no está disponible. Elige las ejecuciones para continuar.'
const optionLabel = (run: RunChoice) =>
  `${run.scenario_name} · ${formatRunDate(run.created_at)} · ${run.id.slice(0, 8)}`

function selectionKey({ baselineId, alternativeId }: ComparisonSelection) {
  return `${baselineId}:${alternativeId}`
}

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

function ComparisonPanel({ projectId, projectName, revision, disabled, search, navigateSelection, onSessionExpired, navigate }: ComparisonProps) {
  const formId = useId()
  const [refresh, setRefresh] = useState(0)
  const [list, setList] = useState<RunList | null>(null)
  const [historical, setHistorical] = useState<RunLookup | null>(null)
  const [lookupError, setLookupError] = useState<SelectionMessage | null>(null)
  const [warning, setWarning] = useState<SelectionMessage | null>(null)
  const [comparison, setComparison] = useState<ComparisonState | null>(null)
  const pageRequest = useRef<AbortController | null>(null)
  const lookupRequest = useRef<AbortController | null>(null)
  const comparisonRequest = useRef<AbortController | null>(null)
  const { selection, invalid } = parseComparisonSelection(search)
  const { baselineId, alternativeId } = selection
  const pair = selectionKey(selection)
  const key = `${projectId}:${revision}:${refresh}`
  const activeList = list?.key === key ? list : null
  const comparisonKey = `${key}:${pair}`
  const activeComparison = comparison?.key === comparisonKey ? comparison : null
  const listedRuns = activeList?.runs ?? []
  const listedIds = new Set(listedRuns.map((run) => run.id))
  const historicalRuns = historical?.key === key ? historical.runs : []
  const currentRuns = [...listedRuns, ...historicalRuns.filter((run) => !listedIds.has(run.id))]
  const validBaseline = !invalid && currentRuns.some((run) => run.id === baselineId) ? baselineId : ''
  const validAlternative = !invalid && currentRuns.some((run) => run.id === alternativeId) ? alternativeId : ''
  const missingBaseline = validBaseline ? '' : baselineId
  const missingAlternative = validAlternative ? '' : alternativeId
  const listLoaded = Boolean(activeList && (!activeList.error || listedRuns.length))
  const activeLookupError = lookupError?.key === comparisonKey ? lookupError.message : null
  const activeWarning = invalid ? invalidSelectionMessage : warning?.key === pair ? warning.message : null
  const expireSession = useEffectEvent(onSessionExpired)
  const repairSelection = useEffectEvent((checkedSearch: string, next: ComparisonSelection, message: string) => {
    if (search !== checkedSearch) return
    setWarning({ key: selectionKey(next), message })
    navigateSelection(next, { replace: true })
  })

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
    }
  }, [key, projectId])

  useEffect(() => {
    if (!invalid) return
    let current = true
    queueMicrotask(() => {
      if (current) repairSelection(search, emptySelection, invalidSelectionMessage)
    })
    return () => { current = false }
  }, [invalid, search])

  useEffect(() => {
    if (invalid || !listLoaded || (!missingBaseline && !missingAlternative)) return
    const request = new AbortController()
    lookupRequest.current = request
    const ids = [missingBaseline, missingAlternative].filter(Boolean)
    function discardUnvalidated() {
      repairSelection(search, { baselineId: validBaseline, alternativeId: validAlternative }, unavailableSelectionMessage)
    }
    void workspaceApi.getProjectRunChoices(projectId, ids, request.signal).then((runs) => {
      if (request.signal.aborted) return
      const returned = new Map(runs.map((run) => [run.id, run]))
      const matched = ids.map((id) => returned.get(id)).filter((run) => run !== undefined)
      if (matched.length !== ids.length) {
        discardUnvalidated()
        return
      }
      setHistorical((previous) => ({ key, runs: [...(previous?.key === key ? previous.runs : []), ...matched] }))
      setLookupError((previous) => previous?.key === comparisonKey ? null : previous)
    }).catch((error: unknown) => {
      if (request.signal.aborted) return
      if (error instanceof WorkspaceError && error.status === 401) expireSession()
      else if (error instanceof WorkspaceError && error.status === 404) discardUnvalidated()
      else setLookupError({ key: comparisonKey, message: messageFor(error) })
    }).finally(() => {
      if (lookupRequest.current === request) lookupRequest.current = null
    })
    return () => {
      request.abort()
      if (lookupRequest.current === request) lookupRequest.current = null
    }
  }, [comparisonKey, invalid, key, listLoaded, missingAlternative, missingBaseline, projectId, search, validAlternative, validBaseline])

  useEffect(() => () => {
    comparisonRequest.current?.abort()
    comparisonRequest.current = null
  }, [comparisonKey])

  function clearComparison() {
    comparisonRequest.current?.abort()
    comparisonRequest.current = null
    setComparison(null)
  }

  function refreshList() {
    clearComparison()
    lookupRequest.current?.abort()
    setWarning(null)
    setLookupError(null)
    setRefresh((previous) => previous + 1)
  }

  function chooseRun(role: 'baseline' | 'alternative', id: string) {
    clearComparison()
    lookupRequest.current?.abort()
    setWarning(null)
    setLookupError(null)
    navigateSelection(setComparisonRun(selection, role, id))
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
    if (disabled || !validBaseline || !validAlternative || validBaseline === validAlternative || comparisonRequest.current) return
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
  const restoring = listLoaded && !invalid && !activeLookupError && Boolean(missingBaseline || missingAlternative)
  const remainingSelection = validBaseline && !validAlternative ? 'Elige la ejecución alternativa.'
    : validAlternative && !validBaseline ? 'Elige la ejecución base.' : null
  const labelBase = `${formId}-baseline`
  const labelAlternative = `${formId}-alternative`
  const baseChoice = currentRuns.find(({ id }) => id === validBaseline)
  const alternativeChoice = currentRuns.find(({ id }) => id === validAlternative)

  return (
    <div className="comparison-panel">
      <form className="comparison-form" onSubmit={(event) => { void compare(event) }}>
        <div className="comparison-pickers">
          <div className="field">
            <label htmlFor={labelBase}>Ejecución base</label>
            <select id={labelBase} disabled={disabled || !currentRuns.length} value={validBaseline}
              onChange={(event) => chooseRun('baseline', event.currentTarget.value)}>
              <option value="">Elige la base</option>
              {currentRuns.map((run) => (
                <option key={run.id} value={run.id} disabled={run.id === validAlternative}>{optionLabel(run)}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor={labelAlternative}>Ejecución alternativa</label>
            <select id={labelAlternative} disabled={disabled || !currentRuns.length} value={validAlternative}
              onChange={(event) => chooseRun('alternative', event.currentTarget.value)}>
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
            : restoring ? 'Recuperando la selección del enlace…'
              : waiting ? 'Comparando ejecuciones…'
                : activeComparison?.status === 'ready' ? <span className="sr-only">Comparación disponible.</span>
                  : !activeList.error && currentRuns.length < 2 ? 'Guarda al menos dos ejecuciones en este proyecto para compararlas.'
                    : remainingSelection}
      </p>
      <p role="alert" className="comparison-status workspace-alert">
        {activeComparison?.status === 'error' ? activeComparison.message : activeWarning ?? activeLookupError ?? activeList?.error}
      </p>
      {!disabled && baseChoice && alternativeChoice && baseChoice.id !== alternativeChoice.id && (
        <OperationalGoals key={comparisonKey} getSamples={async (signal) => {
          try {
            return await Promise.all([
              { role: 'Base', choice: baseChoice }, { role: 'Alternativa', choice: alternativeChoice },
            ].map(async ({ role, choice }) => {
              const run = await workspaceApi.getRun(projectId, choice.scenario_id, choice.id, signal)
              if (run.id !== choice.id || run.scenario_version_id !== choice.scenario_version_id ||
                  run.result.horizon_minutes !== choice.horizon_minutes || run.result.seed !== choice.seed ||
                  run.result.replications.length !== choice.replications) {
                throw new Error('La ejecución recuperada no corresponde a la selección.')
              }
              return { label: `${role} · ${run.scenario_name}`, result: run.result, stochastic: isStochastic(run.config) }
            }))
          } catch (error) {
            if (error instanceof WorkspaceError && error.status === 401 && !signal.aborted) onSessionExpired()
            throw error
          }
        }} />
      )}
      {activeComparison?.status === 'ready' && (
        <ComparisonReport result={activeComparison.result} projectName={projectName}>
          <DecisionComposer key={`decision:${comparisonKey}`} projectId={projectId} comparison={activeComparison.result}
            navigate={navigate} onExpired={onSessionExpired} />
          <PrivateQueueComparison key={comparisonKey} result={activeComparison.result} projectId={projectId}
            disabled={disabled} onSessionExpired={onSessionExpired} />
        </ComparisonReport>
      )}
    </div>
  )
}

export default function RunComparison(props: ComparisonProps) {
  const decisionId = decisionFromSearch(props.search)
  return (
    <div className="run-comparison">
      {decisionId ? <DecisionDetail key={decisionId} projectId={props.projectId} projectName={props.projectName}
        cardId={decisionId} navigate={props.navigate} onExpired={props.onSessionExpired} />
        : <>{decisionId === null && <p role="alert">La dirección de la ficha no es válida.</p>}<ComparisonPanel {...props} /></>}
    </div>
  )
}
