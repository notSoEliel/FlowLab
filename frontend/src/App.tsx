import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ArrowDown, ArrowUp, ChevronDown, CircleAlert, FlaskConical, Pencil, Play, RotateCcw, Settings2, Sparkles, Trash2,
} from 'lucide-react'
import { AssistantDraftDialog, AssistantRunExplanation, useAssistantStatus } from './Assistant'
import { DistributionFields, NumberField, SimulationParameterFields } from './fields'
import { ProcessDiagram } from './ProcessDiagram'
import { ProjectLibraryPanel } from './ProjectLibrary'
import { Results } from './Results'
import type { RunStatus } from './Results'
import {
  exampleModel, formatRunDate, fromSimulationRequest, limits, matchesSavedModel, moveStation, runSimulation, toSimulationRequest,
} from './simulation'
import type { ModelDraft, SimulationRequest, SimulationResult, StationDraft } from './simulation'
import { useProjectLibrary } from './useProjectLibrary'
import { AccountDialog, WorkspaceDialog } from './WorkspaceDialog'
import { workspaceApi } from './workspaceApi'
import type { Account, RunDetail, Scenario } from './workspaceApi'
import { IntervaloPublic } from './IntervaloPublic'
import { projectPath, RouteLink, runPath, useNavigation } from './navigation'
import './intervalo-workspace.css'

function StationInspector({
  stations,
  selectedId,
  select,
  update,
  move,
  remove,
}: {
  stations: StationDraft[]
  selectedId: string
  select: (id: string) => void
  update: (station: StationDraft) => void
  move: (id: string, step: -1 | 1) => void
  remove: (id: string) => void
}) {
  const selectRef = useRef<HTMLSelectElement>(null)
  const index = stations.findIndex((station) => station.id === selectedId)
  const station = stations[index]
  if (!station) return null

  return (
    <section className="inspector frame" aria-labelledby="inspector-title">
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
          <label htmlFor="station-name">Nombre de la estación</label>
          <input
            id="station-name"
            value={station.name}
            maxLength={80}
            required
            onChange={(event) => update({ ...station, name: event.target.value })}
          />
        </div>
        <NumberField
          key={`capacity-${station.id}`}
          label="Capacidad"
          unit="recursos"
          value={station.capacity}
          onChange={(capacity) => update({ ...station, capacity })}
          min={1}
          max={limits.capacity}
        />
        <DistributionFields
          key={`service-${station.id}`}
          label="Distribución de servicio"
          durationLabel="Tiempo de servicio"
          value={station.service}
          onChange={(service) => update({ ...station, service })}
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

function SimulationParameters({ draft, update }: { draft: ModelDraft; update: (values: Partial<ModelDraft>) => void }) {
  return (
    <details className="run-config frame">
      <summary>
        <span className="section-icon"><FlaskConical size={17} aria-hidden="true" /></span>
        <span><strong>Parámetros de simulación</strong><small>Horizonte, llegadas y réplicas</small></span>
        <ChevronDown size={19} aria-hidden="true" className="run-config__chevron" />
      </summary>
      <SimulationParameterFields draft={draft} update={update} />
    </details>
  )
}

export function App() {
  const { path, route, navigate } = useNavigation()
  const [draft, setDraft] = useState(exampleModel)
  const [localEdits, setLocalEdits] = useState(false)
  const [demoCopy, setDemoCopy] = useState<SimulationRequest | null>(null)
  const [selectedId, setSelectedId] = useState('recepcion')
  const [status, setStatus] = useState<RunStatus>('ready')
  const [result, setResult] = useState<SimulationResult | null>(null)
  const [savedResult, setSavedResult] = useState<{ runId: string; projectId: string; scenarioId: string } | null>(null)
  const [resultContext, setResultContext] = useState('')
  const [error, setError] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const [user, setUser] = useState<Account | null>(null)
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
  const running = status === 'running'

  function loadDraft(next: ModelDraft) {
    setDraft(next)
    setLocalEdits(false)
    setSelectedId(next.stations[0]?.id ?? '')
    setResult(null)
    setSavedResult(null)
    setResultContext('')
    setError('')
    setStatus('ready')
    setAssistantEditor(null)
  }

  function loadScenario(scenario: Scenario) {
    loadDraft(fromSimulationRequest(scenario.name, scenario.config))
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
    clearDraft: () => loadDraft(exampleModel()),
    loadScenario,
    showRun: showSavedRun,
    expireSession: () => {
      setUser(null)
      loadDraft(exampleModel())
      setAnnouncement('Sesión cerrada.')
    },
  })
  const { receiveProjects, reportError } = library

  useEffect(() => {
    const controller = new AbortController()
    sessionRequest.current = controller
    async function restoreSession() {
      const { user: currentUser } = await workspaceApi.session(controller.signal)
      if (!currentUser || controller.signal.aborted) return
      setUser(currentUser)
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
  const currentProjectId = library.project?.id
  const wrongProject = Boolean(route.projectId && route.projectId !== currentProjectId)
  const wrongScenario = Boolean(route.scenarioId && route.scenarioId !== library.scenario?.id)
  const wrongRun = Boolean(route.runId && route.runId !== savedResult?.runId)
  const projectUnavailable = Boolean(route.projectId && library.projects &&
    !library.projects.some((project) => project.id === route.projectId))
  const scenarioUnavailable = Boolean(route.scenarioId && !wrongProject && !library.pending &&
    !library.scenarios.some((scenario) => scenario.id === route.scenarioId))

  const selectFromRoute = useEffectEvent(() => {
    if (!route.projectId || !user || !library.projects || busy || projectUnavailable || scenarioUnavailable) return
    if ((wrongProject || wrongScenario) && editingScenario) {
      navigate(projectPath('model', currentProjectId), { replace: true, preserveFocus: true })
      setAnnouncement('Guarda los cambios del escenario antes de abrir otro modelo.')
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

  const focusAfterHistory = useEffectEvent(() => {
    requestAnimationFrame(() => document.getElementById('contenido')?.focus({ preventScroll: true }))
  })
  useEffect(() => {
    const restoreFocus = () => focusAfterHistory()
    window.addEventListener('popstate', restoreFocus)
    return () => window.removeEventListener('popstate', restoreFocus)
  }, [])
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
    setSessionKnown(true)
    void library.listProjects()
  }

  function updateDraft(values: Partial<ModelDraft>) {
    setDraft((current) => ({ ...current, ...values }))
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

  function replaceStation(updated: StationDraft) {
    updateDraft({ stations: draft.stations.map((station) => station.id === updated.id ? updated : station) })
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
    })
    setSelectedId(id)
    setAnnouncement('Estación agregada al final del proceso.')
  }

  function reorderStation(id: string, step: -1 | 1) {
    updateDraft({ stations: moveStation(draft.stations, id, step) })
    setAnnouncement('Se actualizó el orden de las estaciones.')
  }

  function removeStation(id: string) {
    if (draft.stations.length <= 1) return
    const index = draft.stations.findIndex((station) => station.id === id)
    const stations = draft.stations.filter((station) => station.id !== id)
    const next = stations[Math.min(index, stations.length - 1)]
    if (!next) return
    updateDraft({ stations })
    setSelectedId(next.id)
    setAnnouncement('Estación quitada del proceso.')
  }

  function loadExample() {
    loadDraft(exampleModel())
    setAnnouncement('Ejemplo de atención ambulatoria cargado.')
  }

  function openAssistantEditor() {
    setAssistantEditor({ draft, userId: user?.id, projectId: library.project?.id, scenarioId: library.scenario?.id })
  }

  function applyAssistantDraft(next: ModelDraft) {
    if (!assistantEditorCurrent || busy) return
    loadDraft(next)
    setLocalEdits(true)
    setAnnouncement('Borrador aplicado al editor. Puedes revisar, guardar o ejecutar el proceso.')
    editorName.current?.focus()
  }

  function loadDemoCopy(config: SimulationRequest) {
    library.unbindScenario()
    loadDraft(fromSimulationRequest('Atención ambulatoria · copia de la demo', config))
    setSelectedId('consulta')
    setAnnouncement('Copia de la demo abierta en el editor.')
    navigate('/modelo')
  }

  function openDemoModel(config: SimulationRequest) {
    if (busy || (library.scenario ? editingScenario : localEdits)) setDemoCopy(config)
    else loadDemoCopy(config)
  }

  async function simulate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError('')
    setAnnouncement('')
    setResult(null)
    setSavedResult(null)
    setResultContext('')
    try {
      const request = toSimulationRequest(draft)
      setStatus('running')
      const outcome = await runSimulation(request)
      setResult(outcome)
      setStatus('complete')
      setAnnouncement('Simulación completada. Ya puedes revisar los resultados.')
    } catch (problem) {
      setStatus('failed')
      setError(problem instanceof Error ? problem.message : 'No se pudo completar la simulación. Inténtalo de nuevo.')
    }
  }

  async function chooseProject(id: string) {
    const selected = await library.chooseProject(id)
    if (selected === false) return false
    if (route.page === 'model' || route.page === 'history' || route.page === 'compare') {
      navigate(projectPath(route.page, id), { replace: true, preserveFocus: true })
    }
    return selected
  }

  async function openEditor(id: string) {
    const selected = await library.chooseProject(id)
    if (selected !== false) navigate(projectPath('model', id))
    return selected
  }

  function openRun(id: string) {
    if (library.project && library.scenario) navigate(runPath(library.project.id, library.scenario.id, id))
  }

  async function removeProject() {
    const removed = await library.removeProject()
    if (removed && route.projectId) navigate('/proyectos', { replace: true })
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
  const navigation = publicPage
    ? [['Inicio', '/', page === 'home'], ['Cómo funciona', '/como-funciona', page === 'about'], ['Demo', '/demo', page === 'demo'], ['Proyectos', '/proyectos', false]] as const
    : [['Proyectos', '/proyectos', page === 'projects'], ['Modelo', projectPath('model', contextProject), page === 'model'],
        ['Ejecuciones', projectPath('history', contextProject), page === 'history' || page === 'run'],
        ['Comparar', projectPath('compare', contextProject), page === 'compare'], ['Resultados', '/resultados', page === 'results']] as const
  const routeUnavailable = projectUnavailable || scenarioUnavailable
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
      {publicPage ? <IntervaloPublic page={page} navigate={navigate} onOpenDemoModel={openDemoModel} /> : (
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
            editing={editingScenario}
            disabled={busy}
            configured={() => toSimulationRequest(draft)}
            draftName={draft.name}
            renameDraft={(name) => setDraft((current) => ({ ...current, name }))}
            view={panelView}
            chooseProject={chooseProject}
            openEditor={openEditor}
            openRun={openRun}
            removeProject={removeProject}
          />
        ) : null}
        {page === 'model' && (
        <form onSubmit={simulate} noValidate>
          <fieldset disabled={busy} className="workspace__controls">
            <header className="workspace-heading">
              <div className="workspace-heading__project">
                <label htmlFor="model-name">Nombre del proceso</label>
                <div className="editable-title">
                  <input
                    id="model-name"
                    ref={editorName}
                    value={draft.name}
                    maxLength={100}
                    onChange={(event) => updateDraft({ name: event.target.value })}
                    required
                  />
                  <Pencil size={16} aria-hidden="true" />
                </div>
              </div>
              <div className="workspace-heading__actions">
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
            {error ? (
              <p className="run-error" role="alert"><CircleAlert size={18} aria-hidden="true" />{error}</p>
            ) : null}
            <div className="model-grid">
              <ProcessDiagram
                stations={draft.stations}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onAdd={addStation}
                atCapacity={draft.stations.length >= limits.stations}
              />
              <StationInspector
                stations={draft.stations}
                selectedId={selectedId}
                select={setSelectedId}
                update={replaceStation}
                move={reorderStation}
                remove={removeStation}
              />
            </div>
            <SimulationParameters draft={draft} update={updateDraft} />
          </fieldset>
        </form>
        )}
        {(page === 'model' || page === 'results' || page === 'run') && (
        <Results result={result} status={status} context={resultContext}>
          {explainableResult && (
            <AssistantRunExplanation
              key={`${user.id}:${savedResult.projectId}:${savedResult.runId}`}
              availability={assistantAvailability}
              projectId={savedResult.projectId}
              runId={savedResult.runId}
              disabled={busy}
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
          onClose={() => setAssistantEditor(null)}
          onApply={applyAssistantDraft}
        />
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
