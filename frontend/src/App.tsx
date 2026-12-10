import { lazy, Suspense, useEffect, useEffectEvent, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent, RefObject } from 'react'
import {
  ArrowDown, ArrowUp, ChevronDown, CircleAlert, Download, FlaskConical, Pencil, Play, Redo2, RotateCcw, Search, Settings2, Sparkles, Trash2, Undo2, Upload,
} from 'lucide-react'
import { AssistantDraftDialog, AssistantRunExplanation, useAssistantStatus } from './Assistant'
import { EditorCommands } from './EditorCommands'
import { DistributionFields, editorFieldId, NumberField, SimulationParameterFields } from './fields'
import { ProjectLibraryPanel } from './ProjectLibrary'
import { Results } from './Results'
import type { RunStatus } from './Results'
import {
  exampleModel, formatRunDate, fromSimulationRequest, limits, matchesSavedModel, runSimulation, toSimulationRequest, validateModelDraft,
} from './simulation'
import type { DraftIssue, ModelDraft, SimulationRequest, SimulationResult, StationDraft } from './simulation'
import { useProjectLibrary } from './useProjectLibrary'
import { removeDraftIfCurrent, useEditorRecovery } from './useEditorRecovery'
import { AccountDialog, WorkspaceDialog } from './WorkspaceDialog'
import { readRecentProjects, recordRecentProject, removeRecentProject, removeWorkspaceDraft } from './workspaceMemory'
import type { RecentProjects } from './workspaceMemory'
import { workspaceApi } from './workspaceApi'
import type { Account, RunDetail, RunLocation, SavedRun, Scenario } from './workspaceApi'
import { IntervaloPublic } from './IntervaloPublic'
import { clinicCapacityAt, clinicPath } from './clinicDemo'
import type { ProcessExample } from './clinicDemo'
import { comparisonPath, setComparisonRun } from './comparisonSelection'
import type { ComparisonRole, ComparisonSelection } from './comparisonSelection'
import type { HistorySelection } from './ProjectRunHistory'
import { projectPath, RouteLink, runPath, useNavigation } from './navigation'
import { useClinicSession } from './useClinicSession'
import { useDraftHistory } from './useDraftHistory'
import './intervalo-workspace.css'
import './editor-workshop.css'
import './model-exchange.css'

const ProcessDiagram = lazy(() => import('./ProcessDiagram'))
const CapacityExperiment = lazy(() => import('./CapacityExperiment'))
const EditorCapacityTrial = lazy(() => import('./EditorCapacityTrial'))
const ModelImportDialog = lazy(() => import('./ModelImportDialog'))
const noHistorySelection: HistorySelection = { baseline: null, alternative: null }

function CapacityPanel({ projectId, scenario, onSessionExpired }: {
  projectId: string
  scenario: Scenario
  onSessionExpired: () => void
}) {
  const [open, setOpen] = useState(false)
  return <details className="capacity-panel frame" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>Probar un rango de capacidades</summary>
    {open && <Suspense fallback={<p className="workspace-state" role="status">Cargando el experimento…</p>}>
      <CapacityExperiment projectId={projectId} scenario={scenario} onSessionExpired={onSessionExpired} />
    </Suspense>}
  </details>
}

function EditorTrialPanel({ panelRef, draft, selectedId, projectId, saved, onSave, onExpired }: {
  panelRef: RefObject<HTMLDetailsElement | null>
  draft: ModelDraft
  selectedId: string
  projectId?: string
  saved?: Scenario
  onSave?: (name: string, config: SimulationRequest) => Promise<boolean>
  onExpired: () => void
}) {
  const [open, setOpen] = useState(false)
  return <details ref={panelRef} className="capacity-panel editor-trial-panel frame" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>Probar un cambio de capacidad</summary>
    {open && <Suspense fallback={<p className="workspace-state" role="status">Cargando la prueba…</p>}>
      <EditorCapacityTrial draft={draft} selectedId={selectedId} projectId={projectId} saved={saved} onSave={onSave} onExpired={onExpired} />
    </Suspense>}
  </details>
}

function StationInspector({
  stations,
  selectedId,
  select,
  update,
  move,
  remove,
  issues,
  hidden,
}: {
  stations: StationDraft[]
  selectedId: string
  select: (id: string) => void
  update: (station: StationDraft, group?: string) => void
  move: (id: string, step: -1 | 1) => void
  remove: (id: string) => void
  issues: readonly DraftIssue[]
  hidden: boolean
}) {
  const selectRef = useRef<HTMLSelectElement>(null)
  const index = stations.findIndex((station) => station.id === selectedId)
  const station = stations[index]
  if (!station) return null
  const message = (field: DraftIssue['field']) => issues.find((issue) => issue.field === field && issue.stationId === station.id)?.message
  const nameIssue = message('stationName')
  const nameId = editorFieldId('stationName')

  return (
    <section className="inspector frame" id="editor-inspector" aria-labelledby="inspector-title" hidden={hidden}>
      <header className="inspector__header">
        <div className="section-icon"><Settings2 size={18} aria-hidden="true" /></div>
        <div>
          <h2 id="inspector-title">Propiedades</h2>
          <p>Estación {index + 1} de {stations.length}</p>
        </div>
      </header>
      <div className="inspector__fields">
        <div className="field">
          <label htmlFor="active-station">Estación activa</label>
          <select id="active-station" ref={selectRef} value={selectedId} onChange={(event) => select(event.target.value)}>
            {stations.map((item, position) => (
              <option key={item.id} value={item.id}>
                {position + 1}. {item.name.trim() || 'Sin nombre'}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={nameId}>Nombre de la estación</label>
          <input
            id={nameId}
            value={station.name}
            maxLength={160}
            required
            aria-invalid={Boolean(nameIssue) || undefined}
            aria-describedby={nameIssue ? `${nameId}-hint` : undefined}
            onChange={(event) => update({ ...station, name: event.target.value }, `name-${station.id}`)}
          />
          {nameIssue && <span id={`${nameId}-hint`} className="field__hint">{nameIssue}</span>}
        </div>
        <NumberField
          key={`capacity-${station.id}`}
          label="Capacidad"
          unit="recursos"
          value={station.capacity}
          onChange={(capacity) => update({ ...station, capacity }, `capacity-${station.id}`)}
          min={1}
          max={limits.capacity}
          inputId={editorFieldId('stationCapacity')}
          issue={message('stationCapacity')}
        />
        <DistributionFields
          key={`service-${station.id}`}
          label="Distribución de servicio"
          durationLabel="Tiempo de servicio"
          value={station.service}
          onChange={(service) => update({ ...station, service }, service.kind === station.service.kind ? `service-${station.id}` : undefined)}
          inputId={editorFieldId('stationService')}
          issue={message('stationService')}
        />
      </div>
      <div className="inspector__footer">
        <button type="button" className="button button--icon" aria-label="Mover estación antes" title="Mover antes" disabled={index === 0} onClick={() => move(station.id, -1)}>
          <ArrowUp size={17} aria-hidden="true" />
        </button>
        <button type="button" className="button button--icon" aria-label="Mover estación después" title="Mover después" disabled={index === stations.length - 1} onClick={() => move(station.id, 1)}>
          <ArrowDown size={17} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="button button--remove"
          disabled={stations.length <= 1}
          onClick={() => {
            remove(station.id)
            selectRef.current?.focus()
          }}
        >
          <Trash2 size={15} aria-hidden="true" /> Quitar estación
        </button>
      </div>
    </section>
  )
}

function SimulationParameters({ draft, update, issues }: {
  draft: ModelDraft
  update: (values: Partial<ModelDraft>, group?: string) => void
  issues: readonly DraftIssue[]
}) {
  return (
    <details className="run-config frame" id="simulation-parameters">
      <summary>
        <span className="section-icon"><FlaskConical size={17} aria-hidden="true" /></span>
        <span><strong>Parámetros de simulación</strong><small>Horizonte, llegadas y réplicas</small></span>
        <ChevronDown size={19} aria-hidden="true" className="run-config__chevron" />
      </summary>
      <SimulationParameterFields draft={draft} update={update} editor
        issues={Object.fromEntries(issues.filter((issue) => issue.stationId === undefined).map(({ field, message }) => [field, message]))} />
    </details>
  )
}

export function App() {
  const { path, search, hash, route, navigate } = useNavigation()
  const clinic = useClinicSession()
  const editHistory = useDraftHistory()
  const [draft, setDraft] = useState(exampleModel)
  const [localEdits, setLocalEdits] = useState(false)
  const [modelImport, setModelImport] = useState<{ owner?: string } | null>(null)
  const [commandsOpen, setCommandsOpen] = useState(false)
  const fitButton = useRef<HTMLButtonElement>(null)
  const trialPanel = useRef<HTMLDetailsElement>(null)
  const requestedImport = useRef<string | null>(null)
  const [demoCopy, setDemoCopy] = useState<ProcessExample | null>(null)
  const [selectedId, setSelectedId] = useState('recepcion')
  const [inspectorOpen, setInspectorOpen] = useState(true)
  const [status, setStatus] = useState<RunStatus>('ready')
  const [result, setResult] = useState<SimulationResult | null>(null)
  const [savedResult, setSavedResult] = useState<RunLocation | null>(null)
  const [resultContext, setResultContext] = useState('')
  const [error, setError] = useState('')
  const [showIssues, setShowIssues] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [user, setUser] = useState<Account | null>(null)
  const [recentProjects, setRecentProjects] = useState<RecentProjects>({})
  const [historyDraft, setHistoryDraft] = useState<{ scope: string; selection: HistorySelection } | null>(null)
  const [routeNotice, setRouteNotice] = useState('')
  const [sessionKnown, setSessionKnown] = useState(false)
  const [accountDialogOpen, setAccountDialogOpen] = useState(false)
  const [assistantEditor, setAssistantEditor] = useState<{
    draft: ModelDraft
    userId?: string
    projectId?: string
    scenarioId?: string
  } | null>(null)
  const assistantAvailability = useAssistantStatus()
  const editorName = useRef<HTMLInputElement>(null)
  const sessionRequest = useRef<AbortController | null>(null)
  const nextStation = useRef(1)
  const routeAttempt = useRef('')
  const recovery = useEditorRecovery()
  const running = status === 'running'
  const editIssues = showIssues ? validateModelDraft(draft).issues : []
  const titleIssue = editIssues.find(({ field }) => field === 'name')?.message

  function loadDraft(next: ModelDraft) {
    editHistory.clear()
    setDraft(next)
    setLocalEdits(false)
    setSelectedId(next.stations[0]?.id ?? '')
    setInspectorOpen(true)
    setResult(null)
    setSavedResult(null)
    setResultContext('')
    setError('')
    setShowIssues(false)
    setStatus('ready')
    setAssistantEditor(null)
  }

  function setRecent(projectId: string, scenarioId?: string) {
    if (user && recordRecentProject(user.id, projectId, scenarioId)) {
      setRecentProjects(readRecentProjects(user.id).value)
    }
  }

  function openProjectDraft(projectId?: string, keepUnboundDraft = false) {
    const hasRecovery = recovery.enter(user && projectId ? { accountId: user.id, projectId } : null)
    if (user && projectId) setRecent(projectId, readRecentProjects(user.id).value[projectId]?.scenarioId)
    if (keepUnboundDraft && localEdits && !hasRecovery) recovery.persist(draft, selectedId)
    else loadDraft(exampleModel())
  }

  function loadScenario(projectId: string, scenario: Scenario, reason: 'opened' | 'saved' | 'created') {
    if (reason === 'saved') removeDraftIfCurrent(recovery.receipt())
    loadDraft(fromSimulationRequest(scenario.name, scenario.config))
    recovery.enter(user ? { accountId: user.id, projectId, scenarioId: scenario.id } : null, scenario.scenario_version_id)
    setRecent(projectId, scenario.id)
    if (reason === 'created' && route.page === 'model') {
      navigate(projectPath('model', projectId, scenario.id), { replace: true, preserveFocus: true })
    }
  }

  function showSavedRun(run: RunDetail, historical: boolean, projectId: string, scenarioId: string) {
    setError('')
    setResult(run.result)
    setSavedResult({ runId: run.id, projectId, scenarioId })
    setResultContext(historical ? `Historial · ${formatRunDate(run.created_at)}` : 'Ejecución guardada')
    setStatus('complete')
    setAnnouncement('Resultado del escenario guardado disponible.')
  }

  const library = useProjectLibrary({
    clearDraft: openProjectDraft,
    loadScenario,
    showRun: showSavedRun,
    expireSession: () => {
      setUser(null)
      setModelImport(null)
      setRecentProjects({})
      setHistoryDraft(null)
      setRouteNotice('')
      loadDraft(exampleModel())
      setAnnouncement('Sesión cerrada.')
    },
  })
  const { receiveProjects, reportError } = library

  useEffect(() => {
    if (requestedImport.current && library.scenario?.id === requestedImport.current) {
      requestedImport.current = null
      editorName.current?.focus()
    }
  }, [library.scenario?.id])

  useEffect(() => {
    const controller = new AbortController()
    sessionRequest.current = controller
    async function restoreSession() {
      const { user: currentUser } = await workspaceApi.session(controller.signal)
      if (!currentUser || controller.signal.aborted) return
      setUser(currentUser)
      setRecentProjects(readRecentProjects(currentUser.id).value)
      try {
        const projects = await workspaceApi.listProjects(controller.signal)
        if (!controller.signal.aborted) receiveProjects(projects)
      } catch (problem) {
        if (!controller.signal.aborted) {
          reportError(problem instanceof Error ? problem.message : 'No se pudieron cargar los proyectos.')
        }
      }
    }
    void restoreSession().catch(() => {
      // A local instance without storage can still run the manual simulator.
    }).finally(() => {
      if (!controller.signal.aborted) setSessionKnown(true)
    })
    return () => controller.abort()
  }, [receiveProjects, reportError])

  const busy = running || Boolean(library.pending)
  const editingScenario = Boolean(library.scenario &&
    !matchesSavedModel(draft, library.scenario.name, library.scenario.config))
  const dirtyWorkspace = library.scenario ? editingScenario : Boolean(library.project && localEdits)
  const draftProtected = recovery.slot?.persisted === true
  const awaitingRecovery = Boolean(recovery.slot?.pending)
  const draftConflict = recovery.conflict || library.conflict
  const currentProjectId = library.project?.id
  const comparisonScope = user && currentProjectId ? `${user.id}:${currentProjectId}` : ''
  const historySelection = historyDraft?.scope === comparisonScope ? historyDraft.selection : noHistorySelection
  const selectedRunIds = {
    baselineId: historySelection.baseline?.id ?? '', alternativeId: historySelection.alternative?.id ?? '',
  }
  const wrongProject = Boolean(route.projectId && route.projectId !== currentProjectId)
  const wrongScenario = Boolean(route.scenarioId && route.scenarioId !== library.scenario?.id)
  const wrongRun = Boolean(route.runId && route.runId !== savedResult?.runId)
  const projectUnavailable = Boolean(route.projectId && library.projects &&
    !library.projects.some((project) => project.id === route.projectId))
  const scenarioUnavailable = Boolean(route.scenarioId && !wrongProject && !library.pending &&
    !library.scenarios.some((scenario) => scenario.id === route.scenarioId))

  const selectFromRoute = useEffectEvent(() => {
    if (!route.projectId || !user || !library.projects || busy || projectUnavailable) return
    if (scenarioUnavailable) {
      if (route.page === 'model') {
        setRecent(route.projectId)
        setRouteNotice('Ese escenario ya no está disponible. Elige otro en el proyecto.')
        navigate(projectPath('model', route.projectId), { replace: true, preserveFocus: true })
      }
      return
    }
    if ((wrongProject || wrongScenario) && dirtyWorkspace && !draftProtected) {
      navigate(projectPath('model', currentProjectId, library.scenario?.id), { replace: true, preserveFocus: true })
      setRouteNotice('Conserva los cambios del editor antes de abrir otro escenario.')
      return
    }
    const target = wrongProject ? route.projectId : wrongScenario ? route.scenarioId : wrongRun ? route.runId : undefined
    if (!target) {
      routeAttempt.current = ''
      return
    }
    const key = `${user.id}:${path}:${target}`
    if (routeAttempt.current === key) return
    routeAttempt.current = key
    if (wrongProject) void library.chooseProject(target)
    else if (wrongScenario) void library.chooseScenario(target)
    else void library.openRun(target)
  })
  useEffect(() => {
    const pendingRoute = window.setTimeout(() => selectFromRoute(), 0)
    return () => window.clearTimeout(pendingRoute)
  }, [path, user, library.projects, currentProjectId, library.scenario?.id, savedResult?.runId, busy])

  const assistantEditorCurrent = assistantEditor &&
    assistantEditor.draft === draft &&
    assistantEditor.userId === user?.id &&
    assistantEditor.projectId === library.project?.id &&
    assistantEditor.scenarioId === library.scenario?.id
  const explainableResult = user && savedResult && result && status === 'complete' && !editingScenario &&
    savedResult.projectId === library.project?.id && savedResult.scenarioId === library.scenario?.id

  function signIn(account: Account) {
    sessionRequest.current?.abort()
    setAssistantEditor(null)
    setUser(account)
    setModelImport((current) => current && !current.owner ? { owner: account.id } : current)
    setRecentProjects(readRecentProjects(account.id).value)
    setSessionKnown(true)
    void library.listProjects()
  }

  function applyEdit(updated: ModelDraft, nextSelection: string) {
    setDraft(updated)
    setSelectedId(nextSelection)
    recovery.persist(updated, nextSelection)
    setLocalEdits(true)
    setResult(null)
    setSavedResult(null)
    setResultContext('')
    setError('')
    setAnnouncement('')
    setAssistantEditor(null)
    if (status === 'complete') setStatus('stale')
    if (status === 'failed') setStatus('ready')
  }

  function updateDraft(values: Partial<ModelDraft>, nextSelection = selectedId, group?: string) {
    editHistory.record({ model: draft, selectedId }, group)
    applyEdit({ ...draft, ...values }, nextSelection)
  }

  function restoreEdit(direction: 'undo' | 'redo') {
    if (busy || awaitingRecovery) return
    const snapshot = editHistory.restore(direction, { model: draft, selectedId })
    if (!snapshot) return
    applyEdit(snapshot.model, snapshot.selectedId)
    setAnnouncement(direction === 'undo' ? 'Cambio deshecho.' : 'Cambio rehecho.')
  }

  function handleEditShortcut(event: KeyboardEvent<HTMLFormElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return
    const target = event.target
    if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select'))) return
    if (event.altKey && !event.metaKey && !event.ctrlKey && !event.shiftKey && event.code === 'KeyK') {
      if (busy || awaitingRecovery) return
      event.preventDefault()
      setCommandsOpen(true)
      return
    }
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return
    const key = event.key.toLowerCase()
    if (key !== 'z' && key !== 'y') return
    const direction = key === 'y' || event.shiftKey ? 'redo' : 'undo'
    if (!(direction === 'undo' ? editHistory.canUndo : editHistory.canRedo)) return
    event.preventDefault()
    restoreEdit(direction)
  }

  function selectStation(id: string) {
    setSelectedId(id)
    setInspectorOpen(true)
    if (localEdits) recovery.persist(draft, id)
  }

  function focusEditorField(field: DraftIssue['field'], stationId?: string) {
    if (stationId) selectStation(stationId)
    const id = field === 'name' ? 'model-name' : editorFieldId(field)
    if (!stationId && field !== 'name') {
      const panel = document.getElementById('simulation-parameters')
      if (panel instanceof HTMLDetailsElement) panel.open = true
    }
    requestAnimationFrame(() => {
      const input = document.getElementById(id)
      input?.focus({ preventScroll: true })
      input?.scrollIntoView({ block: 'nearest' })
    })
  }

  function replaceStation(updated: StationDraft, group?: string) {
    updateDraft({ stations: draft.stations.map((station) => station.id === updated.id ? updated : station) }, selectedId, group)
  }

  function addStation() {
    if (draft.stations.length >= limits.stations) return
    let id: string
    do {
      id = `estacion-${nextStation.current++}`
    } while (draft.stations.some((station) => station.id === id))
    updateDraft({
      stations: [
        ...draft.stations,
        { id, name: `Estación ${draft.stations.length + 1}`, capacity: '1', service: { kind: 'constant', time: '5' } },
      ],
    }, id)
    setAnnouncement('Estación agregada al final del proceso.')
  }

  function moveToPosition(id: string, position: number) {
    const index = draft.stations.findIndex((station) => station.id === id)
    const moved = draft.stations[index]
    if (!moved || index === position || position < 0 || position >= draft.stations.length) return
    const stations = [...draft.stations]
    stations.splice(index, 1)
    stations.splice(position, 0, moved)
    updateDraft({ stations })
    setAnnouncement(`${moved.name.trim() || 'Estación'} en la posición ${position + 1} de ${stations.length}.`)
  }

  function reorderStation(id: string, step: -1 | 1) {
    moveToPosition(id, draft.stations.findIndex((station) => station.id === id) + step)
  }

  function removeStation(id: string) {
    if (draft.stations.length <= 1) return
    const index = draft.stations.findIndex((station) => station.id === id)
    const stations = draft.stations.filter((station) => station.id !== id)
    const next = stations[Math.min(index, stations.length - 1)]
    if (!next) return
    updateDraft({ stations }, next.id)
    setAnnouncement('Estación quitada del proceso.')
  }

  function loadExample() {
    const example = exampleModel()
    updateDraft(example, example.stations[0]?.id ?? '')
    setAnnouncement('Ejemplo de atención ambulatoria cargado.')
  }

  function openAssistantEditor() {
    setAssistantEditor({ draft, userId: user?.id, projectId: library.project?.id, scenarioId: library.scenario?.id })
  }

  function applyAssistantDraft(next: ModelDraft) {
    if (!assistantEditorCurrent || busy) return
    updateDraft(next, next.stations[0]?.id ?? '')
    setAnnouncement('Borrador aplicado al editor. Puedes revisar, guardar o ejecutar el proceso.')
    editorName.current?.focus()
  }

  function loadDemoCopy(example: ProcessExample) {
    void library.chooseProject('')
    loadDraft(fromSimulationRequest(example.name, example.config))
    setSelectedId(example.stationId)
    setAnnouncement('Copia de la demo abierta en el editor.')
    navigate('/modelo')
  }

  function openDemoModel(example: ProcessExample) {
    if (busy || (library.scenario ? editingScenario : localEdits)) setDemoCopy(example)
    else loadDemoCopy(example)
  }

  async function exportModel() {
    const validation = validateModelDraft(draft)
    if (!validation.request) {
      setShowIssues(true)
      requestAnimationFrame(() => document.getElementById('editor-issues')?.focus())
      return
    }
    try {
      const { downloadModelFile } = await import('./modelExchange')
      downloadModelFile(validation.request, draft.name)
      setAnnouncement('Archivo de configuración descargado.')
    } catch {
      setError('No se pudo descargar el modelo. Vuelve a intentarlo.')
    }
  }

  function openImportedModel(projectId: string, scenario: Scenario) {
    setModelImport(null)
    requestedImport.current = scenario.id
    setRouteNotice('')
    navigate(projectPath('model', projectId, scenario.id))
  }

  async function simulate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || awaitingRecovery) return
    setError('')
    setAnnouncement('')
    const validation = validateModelDraft(draft)
    if (!validation.request) {
      setShowIssues(true)
      requestAnimationFrame(() => document.getElementById('editor-issues')?.focus())
      return
    }
    setShowIssues(false)
    setResult(null)
    setSavedResult(null)
    setResultContext('')
    try {
      setStatus('running')
      const outcome = await runSimulation(validation.request)
      setResult(outcome)
      setStatus('complete')
      setAnnouncement('Simulación completada. Ya puedes revisar los resultados.')
    } catch (problem) {
      setStatus('failed')
      setError(problem instanceof Error ? problem.message : 'No se pudo completar la simulación. Inténtalo de nuevo.')
    }
  }

  async function chooseProject(id: string) {
    setRouteNotice('')
    const selected = await library.chooseProject(id)
    if (selected === false) return false
    if (route.page === 'model' || route.page === 'history' || route.page === 'compare') {
      navigate(projectPath(route.page, id), { replace: true, preserveFocus: true })
    }
    return selected
  }

  async function openEditor(id: string) {
    setRouteNotice('')
    const selected = await library.chooseProject(id, true)
    if (selected !== false) {
      const recent = user ? readRecentProjects(user.id).value[id] : undefined
      navigate(projectPath('model', id, recent?.scenarioId))
    }
    return selected
  }

  async function chooseScenario(id: string) {
    setRouteNotice('')
    const selected = await library.chooseScenario(id)
    if (selected !== false && route.page === 'model') {
      navigate(projectPath('model', currentProjectId, id), { replace: true, preserveFocus: true })
    }
    return selected
  }

  async function saveAlternative(name: string) {
    if (awaitingRecovery) return false
    const receipt = recovery.receipt()
    const saved = await library.createScenario(name, () => toSimulationRequest(draft))
    if (saved) removeDraftIfCurrent(receipt)
    return saved
  }

  function duplicateScenario(scenario: Scenario, name: string) {
    return library.createScenario(name, () => scenario.config, false)
  }

  function retakeDraft() {
    const stored = recovery.retake()
    if (!stored) return
    loadDraft(stored.model)
    setLocalEdits(true)
    if (stored.model.stations.some(({ id }) => id === stored.selectedId)) setSelectedId(stored.selectedId)
    setAnnouncement('Borrador recuperado en el editor.')
    requestAnimationFrame(() => editorName.current?.focus())
  }

  function renameEditor(name: string) {
    const renamed = { ...draft, name }
    setDraft(renamed)
    if (localEdits) recovery.persist(renamed, selectedId)
  }

  function discardDraft() {
    if (!recovery.discard()) return
    setAnnouncement('Borrador descartado.')
    requestAnimationFrame(() => editorName.current?.focus())
  }

  function openRun(id: string) {
    if (library.project && library.scenario) navigate(runPath(library.project.id, library.scenario.id, id))
  }

  function pickComparisonRun(entry: SavedRun, role: ComparisonRole) {
    if (!comparisonScope) return
    const other = role === 'baseline' ? 'alternative' : 'baseline'
    const next = {
      ...historySelection,
      [role]: historySelection[role]?.id === entry.id ? null : entry,
      [other]: historySelection[other]?.id === entry.id ? null : historySelection[other],
    }
    setHistoryDraft({ scope: comparisonScope, selection: next })
  }

  function openHistoryComparison() {
    if (currentProjectId && selectedRunIds.baselineId && selectedRunIds.alternativeId) {
      navigate(comparisonPath(currentProjectId, selectedRunIds))
    }
  }

  function changeComparisonSelection(selection: ComparisonSelection, options?: { replace?: boolean }) {
    if (currentProjectId) navigate(comparisonPath(currentProjectId, selection), { ...options, preserveFocus: true })
  }

  async function removeProject() {
    const scenarios = library.scenarios
    const removed = await library.removeProject()
    if (removed && user && currentProjectId) {
      removeWorkspaceDraft({ accountId: user.id, projectId: currentProjectId })
      for (const scenario of scenarios) {
        removeWorkspaceDraft({ accountId: user.id, projectId: currentProjectId, scenarioId: scenario.id })
      }
      removeRecentProject(user.id, currentProjectId)
      setRecentProjects(readRecentProjects(user.id).value)
    }
    if (removed && route.projectId) navigate('/proyectos', { replace: true })
    return removed
  }

  async function removeScenario() {
    const scenarioId = library.scenario?.id
    const removed = await library.removeScenario()
    if (removed && user && currentProjectId && scenarioId) {
      removeWorkspaceDraft({ accountId: user.id, projectId: currentProjectId, scenarioId })
    }
    if (removed && currentProjectId && route.page === 'model') {
      setRecent(currentProjectId)
      navigate(projectPath('model', currentProjectId), { replace: true, preserveFocus: true })
    }
    return removed
  }

  const page = route.page
  const publicPage = page === 'home' || page === 'demo' || page === 'about'
  const usesPrivateData = page === 'projects' || page === 'history' || page === 'compare' || page === 'run' || wrongProject
  const pageTitle = page === 'projects' ? 'Tus proyectos' : page === 'history' ? 'Ejecuciones del proyecto'
    : page === 'compare' ? 'Comparar escenarios' : page === 'run' ? 'Resultado guardado'
      : page === 'results' ? 'Resultados' : page === 'missing' ? 'Página no disponible' : 'Modelo del proceso'
  const browserTitle = page === 'home' ? 'Simulación de procesos' : page === 'demo' ? 'Demo de simulación'
    : page === 'about' ? 'Cómo funciona' : pageTitle
  useEffect(() => { document.title = `FlowLab · ${browserTitle}` }, [browserTitle])
  const contextProject = route.projectId || currentProjectId
  const contextScenario = library.project?.id === contextProject ? library.scenario?.id : route.scenarioId
  const clinicCapacity = clinicCapacityAt(search)
  const navigation = publicPage
    ? [['Inicio', clinicPath('/', clinicCapacity), page === 'home'], ['Cómo funciona', '/como-funciona', page === 'about'], ['Demo', clinicPath('/demo', clinicCapacity), page === 'demo'], ['Proyectos', '/proyectos', false]] as const
    : [['Proyectos', '/proyectos', page === 'projects'], ['Modelo', projectPath('model', contextProject, contextScenario), page === 'model'],
        ['Ejecuciones', projectPath('history', contextProject), page === 'history' || page === 'run'],
        ['Comparar', projectPath('compare', contextProject), page === 'compare'], ['Resultados', '/resultados', page === 'results']] as const
  const routeUnavailable = projectUnavailable || (scenarioUnavailable && page !== 'model')
  const routeLoading = (wrongProject || wrongScenario || wrongRun) && Boolean(library.pending || !library.projects)
  const routeError = (wrongProject || wrongScenario || wrongRun) && Boolean(library.error)
  const panelView = page === 'projects' || page === 'history' || page === 'compare' || page === 'model' ? page : null

  return (
    <>
      <a href="#contenido" className="skip-link">{page === 'model' ? 'Saltar al modelo' : 'Saltar al contenido'}</a>
      <header className={`topbar ${publicPage ? 'topbar--public' : 'topbar--workspace'}`}>
        <div className="topbar__inner">
          <RouteLink className="wordmark" href="/" navigate={navigate}>
            <span className="intervalo-mark" aria-hidden="true"><i /><i /><i /></span>
            <span>FlowLab</span>
          </RouteLink>
          <nav aria-label={publicPage ? 'Sitio de FlowLab' : 'Espacio de trabajo'} className="topbar__nav">
            {navigation.map(([label, href, active]) => (
              <RouteLink key={label} href={href} navigate={navigate} aria-current={active ? 'page' : undefined}>{label}</RouteLink>
            ))}
          </nav>
          {!user && page !== 'demo' && (
            <button type="button" className="topbar__account" onClick={() => setAccountDialogOpen(true)}>
              Iniciar sesión
            </button>
          )}
        </div>
      </header>
      {publicPage ? <IntervaloPublic page={page} navigate={navigate} search={search} hash={hash} clinic={clinic} onOpenDemoModel={openDemoModel} /> : (
      <main className={`workspace workspace--${page}`} id="contenido" tabIndex={-1}>
        <header className="workspace-page-heading">
          {library.project && page !== 'projects' && !wrongProject && (
            <RouteLink href="/proyectos" navigate={navigate} className="workspace-breadcrumb">{library.project.name}</RouteLink>
          )}
          <h1>{pageTitle}</h1>
          {page === 'model' && <p>Configura la cadena de estaciones y ejecuta una simulación.</p>}
          {page === 'history' && <p>Recupera la configuración y las métricas de cada ejecución guardada.</p>}
          {page === 'compare' && <p>Elige dos ejecuciones del mismo proyecto para medir el efecto de un cambio.</p>}
          {page === 'projects' && user && <p>Abre un proyecto para continuar con sus escenarios.</p>}
          {page === 'projects' && user && <div className="model-exchange-actions">
            <button type="button" className="button button--secondary" aria-haspopup="dialog" disabled={busy}
              onClick={() => setModelImport({ owner: user.id })}><Upload size={16} aria-hidden="true" /> Importar modelo</button>
          </div>}
        </header>
        <div className="sr-only" role="status">{announcement}</div>
        {page === 'missing' ? (
          <p className="workspace-state">Revisa la dirección o vuelve al <RouteLink href="/" navigate={navigate}>inicio</RouteLink>.</p>
        ) : usesPrivateData && !user ? (
          <div className="workspace-state">
            {sessionKnown ? <><p>Inicia sesión para acceder a tus proyectos y ejecuciones.</p>
              <button className="button button--primary" type="button" onClick={() => setAccountDialogOpen(true)}>Entrar a mi cuenta</button></>
              : <p role="status">Comprobando la sesión…</p>}
          </div>
        ) : routeUnavailable || routeError ? (
          <div className="workspace-state">
            <p role="alert">{routeUnavailable ? 'El proyecto o escenario solicitado no está disponible.' : library.error}</p>
            <RouteLink href="/proyectos" navigate={navigate}>Volver a proyectos</RouteLink>
          </div>
        ) : routeLoading || wrongProject || wrongScenario || wrongRun ? (
          <p className="workspace-state" role="status">{library.pending || 'Cargando datos del proyecto…'}</p>
        ) : <>
        {user && panelView ? (
          <ProjectLibraryPanel
            user={user}
            library={library}
            editing={dirtyWorkspace && !awaitingRecovery}
            disabled={busy}
            configured={() => toSimulationRequest(draft)}
            draftName={draft.name}
            renameDraft={renameEditor}
            view={panelView}
            chooseProject={chooseProject}
            openEditor={openEditor}
            openRun={openRun}
            historySelection={historySelection}
            pickComparisonRun={pickComparisonRun}
            openHistoryComparison={openHistoryComparison}
            comparisonSearch={search}
            changeComparisonSelection={changeComparisonSelection}
            navigate={navigate}
            removeProject={removeProject}
            onRemoveScenario={removeScenario}
            onSelectScenario={chooseScenario}
            onDuplicateScenario={duplicateScenario}
            onSaveAlternative={saveAlternative}
            recentProjects={recentProjects}
            draftProtected={draftProtected}
            draftPending={awaitingRecovery}
            draftGuarded={awaitingRecovery || draftConflict}
          />
        ) : null}
        {page === 'model' && (
        <>
        {routeNotice && <p className="workshop-notice" role="status">{routeNotice}</p>}
        {(awaitingRecovery || recovery.conflict) && (
          <section className="workshop-recovery" aria-labelledby="workshop-recovery-title">
            <div>
              <h2 id="workshop-recovery-title">{recovery.conflict ? 'La versión guardada cambió' : 'Hay un borrador en este navegador'}</h2>
              <p>{recovery.conflict
                ? 'Puedes revisar tu edición y guardarla como alternativa. La versión más reciente del escenario se conservará.'
                : 'Retoma tu edición donde la dejaste o continúa con la versión guardada.'}</p>
            </div>
            {awaitingRecovery && (
              <div className="workshop-recovery__actions">
                <button type="button" className="button button--primary" onClick={retakeDraft}>Retomar borrador</button>
                <button type="button" className="button button--secondary" onClick={discardDraft}>Descartar borrador</button>
              </div>
            )}
          </section>
        )}
        <form onSubmit={simulate} onKeyDown={handleEditShortcut} onBlur={editHistory.endGroup} noValidate>
          <fieldset disabled={busy || awaitingRecovery} className="workspace__controls">
            <header className="workspace-heading">
              <div className="workspace-heading__project">
                <label htmlFor="model-name">Nombre del proceso</label>
                <div className="editable-title">
                  <input
                    id="model-name"
                    ref={editorName}
                    value={draft.name}
                    maxLength={100}
                    aria-invalid={Boolean(titleIssue) || undefined}
                    aria-describedby={titleIssue ? 'model-name-hint' : undefined}
                    onChange={(event) => updateDraft({ name: event.target.value }, selectedId, 'name')}
                    required
                  />
                  <Pencil size={16} aria-hidden="true" />
                </div>
                {titleIssue && <span id="model-name-hint" className="field__hint">{titleIssue}</span>}
                {library.project && (
                  <p className="workshop-draft-state" role="status">
                    <span>{draftProtected ? 'Borrador en este navegador'
                      : recovery.slot?.warning === 'other-tab' ? 'Otra pestaña guardó un borrador de este escenario. Tu edición sigue abierta.'
                        : localEdits && recovery.slot?.warning === 'unavailable' ? 'El navegador no pudo guardar el borrador.'
                          : library.scenario ? 'Versión guardada del escenario' : 'Modelo del proyecto sin escenario'}</span>
                    {draftProtected && recovery.slot?.recovered && <small>Recuperado</small>}
                  </p>
                )}
              </div>
              <div className="workspace-heading__actions">
                <div className="workshop-edits" role="group" aria-label="Historial de edición">
                  <button type="button" className="button button--icon" aria-label="Deshacer" title="Deshacer"
                    disabled={!editHistory.canUndo} onClick={() => restoreEdit('undo')}><Undo2 size={16} aria-hidden="true" /></button>
                  <button type="button" className="button button--icon" aria-label="Rehacer" title="Rehacer"
                    disabled={!editHistory.canRedo} onClick={() => restoreEdit('redo')}><Redo2 size={16} aria-hidden="true" /></button>
                </div>
                <button type="button" className="button button--secondary" aria-haspopup="dialog" disabled={!sessionKnown} onClick={openAssistantEditor}>
                  <Sparkles size={16} aria-hidden="true" /> Generar borrador con IA
                </button>
                <button type="button" className="button button--secondary" onClick={loadExample}>
                  <RotateCcw size={16} aria-hidden="true" /> Cargar ejemplo
                </button>
                <button type="submit" className="button button--primary">
                  <Play size={16} aria-hidden="true" fill="currentColor" /> {running ? 'Simulando…' : 'Ejecutar simulación'}
                </button>
              </div>
            </header>
            <div className="model-exchange-actions" role="group" aria-label="Archivos de configuración">
              <button type="button" className="button button--text" onClick={() => void exportModel()}>
                <Download size={16} aria-hidden="true" /> Descargar modelo actual
              </button>
              <button type="button" className="button button--text" aria-haspopup="dialog" disabled={!sessionKnown}
                onClick={() => setModelImport({ owner: user?.id })}><Upload size={16} aria-hidden="true" /> Importar modelo</button>
            </div>
            <div className="workshop-parameters" aria-label="Parámetros actuales">
              <button type="button" onClick={() => focusEditorField('horizon')}>Horizonte <strong>{draft.horizon || '—'} min</strong></button>
              <button type="button" onClick={() => focusEditorField('replications')}>Réplicas <strong>{draft.replications || '—'}</strong></button>
              <button type="button" onClick={() => {
                if (draft.arrivals.enabled) focusEditorField('arrivalInterval')
                else {
                  const panel = document.getElementById('simulation-parameters')
                  if (panel instanceof HTMLDetailsElement) {
                    panel.open = true
                    panel.querySelector<HTMLInputElement>('input[type="checkbox"]')?.focus()
                  }
                }
              }}>Llegadas <strong>{draft.arrivals.enabled
                ? `${draft.arrivals.interval.kind === 'exponential' ? 'Media de ' : 'Cada '}${draft.arrivals.interval.time || '—'} min`
                : 'Desactivadas'}</strong></button>
            </div>
            {editIssues.length > 0 && (
              <section className="workshop-issues" id="editor-issues" tabIndex={-1} role="alert" aria-labelledby="editor-issues-title">
                <h2 id="editor-issues-title">Revisa los parámetros antes de simular</h2>
                <ul>
                  {editIssues.map((issue) => (
                    <li key={`${issue.field}/${issue.stationId ?? ''}`}>
                      {issue.field === 'stations' || issue.field === 'visits' ? issue.message : (
                        <button type="button" className="workshop-issues__link" onClick={() => focusEditorField(issue.field, issue.stationId)}>
                          {issue.message}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {error ? (
              <p className="run-error" role="alert"><CircleAlert size={18} aria-hidden="true" />{error}</p>
            ) : null}
            <div className="workshop-diagram-actions">
              <button type="button" className="button button--text" aria-haspopup="dialog" aria-keyshortcuts="Alt+K"
                onClick={() => setCommandsOpen(true)}>
                <Search size={16} aria-hidden="true" /> Buscar acciones <kbd aria-hidden="true">Alt K</kbd>
              </button>
              <button type="button" className="button button--text" aria-controls="editor-inspector" aria-expanded={inspectorOpen}
                onClick={() => setInspectorOpen((visible) => !visible)}>
                <Settings2 size={16} aria-hidden="true" /> {inspectorOpen ? 'Ocultar propiedades' : 'Mostrar propiedades'}
              </button>
            </div>
            <div className={`model-grid${inspectorOpen ? '' : ' model-grid--expanded'}`}>
              <Suspense fallback={<p className="workspace-state" role="status">Cargando el diagrama…</p>}>
                <ProcessDiagram
                  stations={draft.stations}
                  selectedId={selectedId}
                  onSelect={selectStation}
                  onAdd={addStation}
                  onReorder={moveToPosition}
                  atCapacity={draft.stations.length >= limits.stations}
                  fitButtonRef={fitButton}
                />
              </Suspense>
              <ol className="workshop-stations" aria-label="Estaciones en orden">
                {draft.stations.map((station, index) => (
                  <li key={station.id}>
                    <button type="button" aria-current={station.id === selectedId ? 'true' : undefined} onClick={() => selectStation(station.id)}>
                      <span>{index + 1}</span> {station.name.trim() || 'Sin nombre'}
                    </button>
                  </li>
                ))}
              </ol>
              <StationInspector
                stations={draft.stations}
                selectedId={selectedId}
                select={selectStation}
                update={replaceStation}
                move={reorderStation}
                remove={removeStation}
                issues={editIssues}
                hidden={!inspectorOpen}
              />
            </div>
            <SimulationParameters draft={draft} issues={editIssues} update={(values, group) => updateDraft(values, selectedId, group)} />
          </fieldset>
        </form>
        {!awaitingRecovery && (
          <EditorTrialPanel key={`trial:${user?.id}:${library.project?.id}:${library.scenario?.scenario_version_id}`} panelRef={trialPanel}
            draft={draft} selectedId={selectedId} projectId={library.project?.id} saved={library.scenario}
            onSave={user && library.project ? (name, config) => library.createScenario(name, () => config, false) : undefined}
            onExpired={library.sessionExpired} />
        )}
        {user && library.project && library.scenario?.scenario_version_id && (
          <CapacityPanel key={`sweep:${user.id}:${library.project.id}:${library.scenario.scenario_version_id}`}
            projectId={library.project.id} scenario={library.scenario} onSessionExpired={library.sessionExpired} />
        )}
        </>
        )}
        {(page === 'model' || page === 'results' || page === 'run') && (
        <Results result={result} status={status} context={resultContext} savedRun={savedResult}
          comparisonActions={user && savedResult && savedResult.projectId === currentProjectId && (
            <>
              <RouteLink href={comparisonPath(savedResult.projectId, setComparisonRun(selectedRunIds, 'baseline', savedResult.runId))}
                navigate={navigate} className="button button--text">Usar como base</RouteLink>
              <RouteLink href={comparisonPath(savedResult.projectId, setComparisonRun(selectedRunIds, 'alternative', savedResult.runId))}
                navigate={navigate} className="button button--text">Usar como alternativa</RouteLink>
            </>
          )}>
          {({ openStation }) => explainableResult && (
            <AssistantRunExplanation
              key={`${user.id}:${savedResult.projectId}:${savedResult.runId}`}
              availability={assistantAvailability}
              projectId={savedResult.projectId}
              runId={savedResult.runId}
              disabled={busy}
              onOpenObservation={(reference) => {
                if (reference.station_id) openStation(reference.station_id)
                else document.getElementById(`result-metric-${reference.metric}`)?.focus()
              }}
            />
          )}
        </Results>
        )}
        </>}
      </main>
      )}
      <footer className="site-footer">
        <div className="site-footer__inner">
          <RouteLink href="/" navigate={navigate}>FlowLab</RouteLink>
          <RouteLink href="/como-funciona" navigate={navigate}>Cómo funciona</RouteLink>
        </div>
      </footer>
      {assistantEditorCurrent && (
        <AssistantDraftDialog
          availability={assistantAvailability}
          signedIn={Boolean(user)}
          editorName={draft.name}
          baselineDraft={assistantEditor.draft}
          onClose={() => setAssistantEditor(null)}
          onApply={applyAssistantDraft}
        />
      )}
      {commandsOpen && page === 'model' && (
        <EditorCommands stations={draft.stations} onClose={() => setCommandsOpen(false)}
          onSelect={(id) => focusEditorField('stationName', id)}
          onFit={() => {
            fitButton.current?.click()
            fitButton.current?.focus()
          }}
          onTry={() => {
            const panel = trialPanel.current
            if (panel) {
              panel.open = true
              panel.querySelector('summary')?.focus()
            }
          }} />
      )}
      {modelImport && (!modelImport.owner || modelImport.owner === user?.id) && (
        <Suspense fallback={<p className="workspace-state" role="status">Cargando importación…</p>}>
          <ModelImportDialog projects={library.projects} accountId={user?.id} canOpen={
            !(library.scenario ? editingScenario : localEdits) || draftProtected}
            onClose={() => setModelImport(null)} onSignIn={() => setAccountDialogOpen(true)}
            onSave={library.receiveImportedScenario} onOpen={openImportedModel} onExpired={library.sessionExpired}
            onNewProject={(project) => receiveProjects((current) => [project, ...(current ?? [])])} />
        </Suspense>
      )}
      {accountDialogOpen ? <AccountDialog onClose={() => setAccountDialogOpen(false)} onSignIn={signIn} /> : null}
      {demoCopy && (
        <WorkspaceDialog title="Abrir una copia de la demo" onClose={() => setDemoCopy(null)}>
          <form className="workspace-dialog__form" method="dialog">
            <div className="workspace-dialog__fields">
              <p>{busy ? 'Espera a que termine la operación en curso.' : 'Abrir la copia reemplaza el modelo actual del editor. Los escenarios guardados siguen disponibles en tu proyecto.'}</p>
              <div className="workspace-dialog__actions">
                <button type="submit" className="button button--secondary" data-initial-focus>Cancelar</button>
                <button type="button" className="button button--primary" disabled={busy} onClick={(event) => {
                  event.currentTarget.closest('dialog')?.close()
                  loadDemoCopy(demoCopy)
                }}>Abrir copia</button>
              </div>
            </div>
          </form>
        </WorkspaceDialog>
      )}
    </>
  )
}
