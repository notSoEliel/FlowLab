import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ArrowDown, ArrowUp, ChevronDown, CircleAlert, FlaskConical, GitFork, Pencil, Play, RotateCcw, Settings2, Sparkles, Trash2,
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
import type { ModelDraft, SimulationResult, StationDraft } from './simulation'
import { useProjectLibrary } from './useProjectLibrary'
import { AccountDialog } from './WorkspaceDialog'
import { workspaceApi } from './workspaceApi'
import type { Account, RunDetail, Scenario } from './workspaceApi'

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
  const [draft, setDraft] = useState(exampleModel)
  const [selectedId, setSelectedId] = useState('recepcion')
  const [status, setStatus] = useState<RunStatus>('ready')
  const [result, setResult] = useState<SimulationResult | null>(null)
  const [savedResult, setSavedResult] = useState<{ runId: string; projectId: string; scenarioId: string } | null>(null)
  const [resultContext, setResultContext] = useState('')
  const [error, setError] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const [user, setUser] = useState<Account | null>(null)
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
  const running = status === 'running'

  function loadDraft(next: ModelDraft) {
    setDraft(next)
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
    })
    return () => controller.abort()
  }, [receiveProjects, reportError])

  const busy = running || Boolean(library.pending)
  const editingScenario = Boolean(library.scenario &&
    !matchesSavedModel(draft, library.scenario.name, library.scenario.config))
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
    void library.listProjects()
  }

  function updateDraft(values: Partial<ModelDraft>) {
    setDraft((current) => ({ ...current, ...values }))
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
    setAnnouncement('Borrador aplicado al editor. Puedes revisar, guardar o ejecutar el proceso.')
    editorName.current?.focus()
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

  return (
    <>
      <a href="#modelo" className="skip-link">Saltar al modelo</a>
      <header className="topbar">
        <div className="topbar__inner">
          <div className="wordmark">
            <span className="wordmark__icon"><GitFork size={21} aria-hidden="true" /></span>
            <span>FlowLab</span>
          </div>
          <nav aria-label="Secciones de la simulación" className="topbar__nav">
            <a href="#modelo">Modelo</a>
            <a href="#resultados">Resultados</a>
          </nav>
          {user ? (
            <a href="#proyectos" className="topbar__account">Proyectos</a>
          ) : (
            <button type="button" className="topbar__account" onClick={() => setAccountDialogOpen(true)}>
              Iniciar sesión
            </button>
          )}
        </div>
      </header>
      <main className="workspace" id="modelo" tabIndex={-1}>
        <h1 className="sr-only">Editor de simulación</h1>
        {user ? (
          <ProjectLibraryPanel
            user={user}
            library={library}
            editing={editingScenario}
            disabled={busy}
            configured={() => toSimulationRequest(draft)}
            draftName={draft.name}
            renameDraft={(name) => setDraft((current) => ({ ...current, name }))}
          />
        ) : null}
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
                <button type="button" className="button button--secondary" aria-haspopup="dialog" onClick={openAssistantEditor}>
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
        <div className="sr-only" role="status">{announcement}</div>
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
      </main>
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
    </>
  )
}
