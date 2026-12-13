import { EmptyFlow } from './MotionHero'
import { lazy, Suspense, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { ArrowRight, ChevronDown, Copy, FolderOpen, LogOut, Play, Plus, RotateCcw, Save, Trash2 } from 'lucide-react'
import type { ProjectLibrary } from './useProjectLibrary'
import type { Account, Project, SavedRun, Scenario } from './workspaceApi'
import type { ComparisonRole, ComparisonSelection } from './comparisonSelection'
import { ProjectRunHistory } from './ProjectRunHistory'
import type { HistorySelection } from './ProjectRunHistory'
import { formatRunDate, stationCount } from './simulation'
import type { SimulationRequest } from './simulation'
import type { RecentProjects } from './workspaceMemory'
import { WorkspaceDialog } from './WorkspaceDialog'
import './editor-workshop.css'
import './project-directory.css'

const RunComparison = lazy(() => import('./RunComparison'))
const ProjectDecisions = lazy(() => import('./DecisionCards').then((module) => ({ default: module.ProjectDecisions })))

type PanelView = 'projects' | 'model' | 'history' | 'compare'

type ResourceDialog =
  | {
      title: string
      field: string
      submit: string
      initial: string
      action: (name: string) => Promise<boolean>
    }
  | {
      title: string
      description: string
      submit: string
      destructive?: boolean
      action: () => void | Promise<boolean | void>
    }

const projectListLimit = 100
const previewStationLimit = 3
const previewHeadingId = 'project-preview-heading'
const projectOrderLabels = { opened: 'Última apertura', updated: 'Última edición' }
type ProjectOrder = keyof typeof projectOrderLabels

function normalizedName(name: string) {
  return name.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-PA').trim()
}

function ProjectPreview({ project, scenarioName, currentConfig, loading, children }: {
  project: Project | undefined
  scenarioName: string | undefined
  currentConfig: SimulationRequest | undefined
  loading: boolean
  children?: ReactNode
}) {
  const stations = currentConfig?.stations ?? []
  const remaining = stations.length - previewStationLimit
  return (
    <section className="project-preview" id="project-preview" aria-labelledby={previewHeadingId} aria-busy={loading}>
      <h4 id={previewHeadingId} tabIndex={-1}>Vista previa del proceso</h4>
      {loading ? (
        <p>Cargando escenarios del proyecto…</p>
      ) : project ? (
        <>
          <p className="project-preview__title">{project.name}</p>
          {currentConfig && scenarioName ? (
            <>
              <p>{scenarioName} · {stationCount(stations.length)}</p>
              <ol aria-label="Estaciones del proceso">
                {stations.slice(0, previewStationLimit).map((station) => <li key={station.id}>{station.name}</li>)}
              </ol>
              {remaining > 0 && (
                <details>
                  <summary>Ver {stationCount(remaining)} más</summary>
                  <ol start={previewStationLimit + 1} aria-label="Estaciones restantes">
                    {stations.slice(previewStationLimit).map((station) => <li key={station.id}>{station.name}</li>)}
                  </ol>
                </details>
              )}
            </>
          ) : (
            <p>Este proyecto todavía no tiene escenarios guardados.</p>
          )}
          {children}
        </>
      ) : (
        <p>Selecciona el nombre de un proyecto para ver sus estaciones.</p>
      )}
    </section>
  )
}

function ProjectDirectory({
  projects, activeProject, previewScenario, loadingPreview, recentProjects, disabled, selectProject, openEditor, summary,
}: {
  projects: Project[]
  activeProject: Project | undefined
  previewScenario: Scenario | undefined
  loadingPreview: boolean
  recentProjects: RecentProjects
  disabled: boolean
  selectProject: (id: string) => void
  openEditor: (id: string) => void
  summary?: ReactNode
}) {
  const [query, setQuery] = useState('')
  const [order, setOrder] = useState<ProjectOrder>('opened')
  const searchRef = useRef<HTMLInputElement>(null)
  const needle = normalizedName(query)

  if (!projects.length) return <p className="project-library__empty"><EmptyFlow />Crea un proyecto para guardar escenarios y volver a sus resultados.</p>

  const openedAt = (item: Project) => recentProjects[item.id]?.openedAt ?? -1
  const ordered = projects.filter((item) => normalizedName(item.name).includes(needle)).sort((first, second) => (
    (order === 'opened' ? openedAt(second) - openedAt(first) : 0)
    || Date.parse(second.updated_at) - Date.parse(first.updated_at)
    || first.name.localeCompare(second.name, 'es-PA', { sensitivity: 'base' })
    || first.id.localeCompare(second.id)
  ))
  const firstMatch = ordered[0]
  const priorityId = order === 'opened' && firstMatch && recentProjects[firstMatch.id] ? firstMatch.id : undefined

  function clearQuery() {
    setQuery('')
    searchRef.current?.focus()
  }

  return (
    <section className="project-workshop" aria-labelledby="project-workshop-title">
      <header className="project-workshop__heading">
        <h3 id="project-workshop-title">Tu biblioteca</h3>
        <p className="project-workshop__total" role="status">
          {needle ? `${ordered.length} de ${projects.length} proyectos` : `${projects.length} ${projects.length === 1 ? 'proyecto' : 'proyectos'}`}
          <span className="sr-only">. Orden por {projectOrderLabels[order].toLocaleLowerCase('es-PA')}.</span>
        </p>
      </header>
      <search className="project-workshop__filters" aria-label="Explorar la biblioteca">
        <div className="field">
          <label htmlFor="project-search">Buscar proyectos</label>
          <input ref={searchRef} id="project-search" type="search" autoComplete="off"
            value={query} onChange={(event) => setQuery(event.currentTarget.value)} />
        </div>
        <div className="field">
          <label htmlFor="project-order">Ordenar proyectos</label>
          <select id="project-order" value={order}
            onChange={(event) => setOrder(event.currentTarget.value === 'updated' ? 'updated' : 'opened')}
          >
            <option value="opened">{projectOrderLabels.opened}</option>
            <option value="updated">{projectOrderLabels.updated}</option>
          </select>
        </div>
      </search>
      {projects.length >= projectListLimit && (
        <p className="project-workshop__scope">La búsqueda abarca hasta los {projectListLimit} proyectos editados más recientemente.</p>
      )}
      <div className="project-workshop__content">
        <ProjectPreview project={activeProject} scenarioName={previewScenario?.name}
          currentConfig={previewScenario?.config} loading={loadingPreview}>
          {summary}
        </ProjectPreview>
        {ordered.length > 0 ? (
          <ul className="project-directory">
            {ordered.map((item) => {
              const active = item.id === activeProject?.id
              const recent = recentProjects[item.id]
              const opened = order === 'opened' && recent ? new Date(recent.openedAt) : null
              const hasOpeningDate = opened !== null && Number.isFinite(opened.getTime())
              const date = hasOpeningDate ? opened.toISOString() : item.updated_at
              const titleId = `project-workshop-title-${item.id}`
              const priority = item.id === priorityId
              return (
                <li key={item.id} aria-current={active ? 'true' : undefined} data-priority={priority || undefined}>
                  <span className="project-workshop__icon"><FolderOpen size={18} aria-hidden="true" /></span>
                  <div className="project-workshop__item">
                    <h4 id={titleId}>
                      <button className="project-workshop__name" type="button" disabled={disabled}
                        aria-controls="project-preview" onClick={() => selectProject(item.id)}
                      >{item.name}</button>
                    </h4>
                    <p>{hasOpeningDate ? 'Última apertura' : 'Última edición'} <time dateTime={date}>{formatRunDate(date)}</time></p>
                    {active && <span className="workshop-current">Proyecto activo</span>}
                  </div>
                  <button type="button" className={`button ${priority ? 'button--primary' : 'button--secondary'}`} disabled={disabled}
                    aria-describedby={titleId} onClick={() => openEditor(item.id)}
                  >
                    {recent ? 'Continuar' : 'Abrir modelo'} <ArrowRight size={16} aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="project-workshop__no-match">
            <p>No hay proyectos que coincidan con la búsqueda.</p>
            <button className="button button--secondary" type="button" onClick={clearQuery}>Limpiar búsqueda</button>
          </div>
        )}
      </div>
    </section>
  )
}

function ScenarioDirectory({
  scenarios, activeId, disabled, select, duplicate,
}: {
  scenarios: Scenario[]
  activeId: string | undefined
  disabled: boolean
  select: (id: string) => void
  duplicate: (item: Scenario) => void
}) {
  if (!scenarios.length) return null

  return (
    <details className="scenario-workshop">
      <summary>
        <ChevronDown size={16} aria-hidden="true" className="scenario-workshop__chevron" />
        Escenarios del proyecto
        <span className="scenario-workshop__count">{scenarios.length}</span>
      </summary>
      <ul className="scenario-workshop__list">
        {scenarios.map((item) => {
          const titleId = `scenario-workshop-title-${item.id}`
          const active = item.id === activeId
          return (
            <li key={item.id} aria-current={active ? 'true' : undefined}>
              <strong id={titleId}>{item.name}</strong>
              {active ? <span className="workshop-current">Escenario activo</span> : null}
              <div className="scenario-workshop__actions">
                <button className="button button--text" type="button" disabled={disabled || active}
                  aria-describedby={titleId} onClick={() => select(item.id)}
                >Abrir modelo</button>
                <button className="button button--secondary" type="button" disabled={disabled}
                  aria-describedby={titleId} onClick={() => duplicate(item)}
                ><Copy size={15} aria-hidden="true" /> Duplicar</button>
              </div>
            </li>
          )
        })}
      </ul>
    </details>
  )
}

export function ProjectLibraryPanel({
  user, library, editing, disabled, configured, draftName, renameDraft, view, chooseProject, openEditor, openRun, removeProject,
  onSelectScenario, onDuplicateScenario, onSaveAlternative, onRemoveScenario, recentProjects, draftProtected, draftGuarded, draftPending,
  historySelection, pickComparisonRun, openHistoryComparison, comparisonSearch, changeComparisonSelection,
  navigate,
}: {
  user: Account
  library: ProjectLibrary
  editing: boolean
  disabled: boolean
  configured: () => SimulationRequest
  draftName: string
  renameDraft: (name: string) => void
  view: PanelView
  chooseProject: (id: string) => Promise<boolean | void>
  openEditor: (id: string) => Promise<boolean | void>
  openRun: (id: string) => void
  historySelection: HistorySelection
  pickComparisonRun: (run: SavedRun, role: ComparisonRole) => void
  openHistoryComparison: () => void
  comparisonSearch: string
  changeComparisonSelection: (selection: ComparisonSelection, options?: { replace?: boolean }) => void
  navigate: (href: string) => void
  removeProject: () => Promise<boolean>
  onSelectScenario: (id: string) => Promise<boolean | void>
  onDuplicateScenario: (scenario: Scenario, name: string) => Promise<boolean>
  onSaveAlternative: (name: string) => Promise<boolean>
  onRemoveScenario: () => Promise<boolean>
  recentProjects: RecentProjects
  draftProtected: boolean
  draftGuarded: boolean
  draftPending: boolean
}) {
  const [dialog, setDialog] = useState<ResourceDialog | null>(null)
  const [dialogError, setDialogError] = useState('')
  const { project, scenario } = library
  const recentScenarioId = project ? recentProjects[project.id]?.scenarioId : undefined
  const previewScenario = scenario ?? library.scenarios.find((item) => item.id === recentScenarioId) ?? library.scenarios[0]
  let validDraft = true
  if (view === 'model' && project) {
    try {
      configured()
    } catch {
      validDraft = false
    }
  }

  function open(next: ResourceDialog) {
    library.clearError()
    setDialogError('')
    setDialog(next)
  }

  function confirmSwitch(action: () => void | Promise<boolean | void>) {
    if (editing && !draftProtected) {
      open({
        title: 'Descartar cambios',
        description: 'Los cambios de este escenario todavía no se han guardado.',
        submit: 'Descartar cambios',
        action,
      })
    } else {
      void action()
    }
  }

  function selectScenario(id: string) {
    if (id !== (scenario?.id ?? '')) confirmSwitch(() => onSelectScenario(id))
  }

  function selectProjectPreview(id: string) {
    const revealPreview = () => document.getElementById(previewHeadingId)?.focus()
    if (id === project?.id) {
      revealPreview()
      return
    }
    confirmSwitch(async () => {
      if (await chooseProject(id) === false) return false
      requestAnimationFrame(revealPreview)
      return true
    })
  }

  function duplicateScenario(item: Scenario) {
    open({
      title: 'Duplicar escenario', field: 'Nombre del escenario', submit: 'Duplicar escenario',
      initial: `${item.name.slice(0, 94).trimEnd()} copia`,
      action: (name) => onDuplicateScenario(item, name),
    })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const element = event.currentTarget.closest('dialog')
    if (!dialog || library.pending) return
    if ('field' in dialog) {
      const name = String(new FormData(event.currentTarget).get('resource-name')).trim()
      if (!name) {
        setDialogError('Escribe un nombre.')
        return
      }
      if (await dialog.action(name)) element?.close()
    } else if (await dialog.action() !== false) {
      element?.close()
    }
  }

  return (
    <section className={`project-library project-library--${view} frame`} id="proyectos" aria-labelledby="projects-title">
      <header className="project-library__header">
        <div className="library-heading">
          <div className="section-icon"><FolderOpen size={18} aria-hidden="true" /></div>
          <h2 id="projects-title">Proyectos guardados</h2>
        </div>
        {view === 'model' && !disabled && !draftPending && (
          <a className="project-library__editor-jump" href="#model-name" onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
            const field = document.getElementById('model-name')
            if (!field) return
            event.preventDefault()
            field.focus()
          }}>Ir al editor</a>
        )}
        <div className="project-library__account">
          <span className="project-library__email">{user.email}</span>
          <button type="button" className="button button--secondary" disabled={disabled} onClick={() => confirmSwitch(library.logout)}>
            <LogOut size={16} aria-hidden="true" /> Cerrar sesión
          </button>
        </div>
      </header>
      <div className="project-library__grid">
        <div className="project-library__selection" aria-label="Selección de proyecto y escenario">
          <section className="project-library__slot">
            <div className="field">
              <label htmlFor="active-project">Proyecto activo</label>
              <select id="active-project" value={project?.id ?? ''} disabled={disabled || !library.projects?.length}
                onChange={(event) => {
                  const id = event.currentTarget.value
                  confirmSwitch(() => chooseProject(id))
                }}
              >
                <option value="">Elige un proyecto</option>
                {library.projects?.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
              </select>
            </div>
            <div className="resource-actions">
              <button type="button" className="button button--secondary" disabled={disabled || !library.projects}
                onClick={() => open({
                  title: 'Nuevo proyecto', field: 'Nombre del proyecto', submit: 'Crear proyecto', initial: '', action: library.createProject,
                })}
              >
                <Plus size={16} aria-hidden="true" /> Nuevo proyecto
              </button>
              {project ? (
                <>
                  <button type="button" className="button button--text" disabled={disabled}
                    onClick={() => open({
                      title: 'Renombrar proyecto', field: 'Nombre del proyecto', submit: 'Guardar nombre', initial: project.name,
                      action: library.renameProject,
                    })}
                  >Renombrar proyecto</button>
                  <button type="button" className="button button--icon button--danger" aria-label="Eliminar proyecto" disabled={disabled}
                    onClick={() => open({
                      title: 'Eliminar proyecto',
                      description: `Se eliminarán «${project.name}», sus escenarios y sus ejecuciones.`,
                      submit: 'Eliminar proyecto', action: removeProject, destructive: true,
                    })}
                  ><Trash2 size={16} aria-hidden="true" /></button>
                </>
              ) : null}
              {!library.projects && library.error ? (
                <button type="button" className="button button--text" disabled={disabled} onClick={() => { void library.listProjects() }}>Recargar proyectos</button>
              ) : null}
            </div>
          </section>

          {(view === 'model' || view === 'history') && <section className="project-library__slot">
            <div className="field">
              <label htmlFor="active-scenario">Escenario activo</label>
              <select id="active-scenario" value={scenario?.id ?? ''} disabled={disabled || !project || !library.scenarios.length}
                onChange={(event) => selectScenario(event.currentTarget.value)}
              >
                <option value="">Borrador sin guardar</option>
                {library.scenarios.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
              </select>
            </div>
            {view === 'model' && <div className="resource-actions">
              <button type="button" className="button button--secondary"
                disabled={disabled || !project || !validDraft || draftPending || Boolean(scenario && !editing)}
                onClick={() => open({
                  title: scenario ? 'Guardar como alternativa' : 'Guardar como escenario',
                  field: 'Nombre del escenario',
                  submit: scenario ? 'Guardar alternativa' : 'Guardar escenario',
                  initial: '',
                  action: onSaveAlternative,
                })}
              >
                <Save size={16} aria-hidden="true" /> {scenario ? 'Guardar como alternativa' : 'Guardar como escenario'}
              </button>
              {scenario ? (
                <>
                  <button type="button" className="button button--text" disabled={disabled || library.conflict}
                    onClick={() => open({
                      title: 'Renombrar escenario', field: 'Nombre del escenario', submit: 'Guardar nombre', initial: scenario.name,
                      action: (name) => library.updateScenario(() => ({ name }), renameDraft),
                    })}
                  >Renombrar escenario</button>
                  <button type="button" className="button button--icon button--danger" aria-label="Eliminar escenario" disabled={disabled}
                    onClick={() => open({
                      title: 'Eliminar escenario',
                      description: `Se eliminarán «${scenario.name}» y sus ejecuciones.`,
                      submit: 'Eliminar escenario', action: onRemoveScenario, destructive: true,
                    })}
                  ><Trash2 size={16} aria-hidden="true" /></button>
                </>
              ) : null}
            </div>}
          </section>}
        </div>
        {view === 'history' && <ProjectRunHistory runs={library.history} selection={historySelection}
          scenarioSelected={Boolean(scenario)} disabled={disabled} openRun={openRun}
          pick={pickComparisonRun} compare={openHistoryComparison} />}
      </div>

      {view === 'projects' && library.projects && (
        <ProjectDirectory key={user.id} projects={library.projects} activeProject={project} previewScenario={previewScenario}
          loadingPreview={library.pending === 'Cargando escenarios…'} recentProjects={recentProjects} disabled={disabled}
          selectProject={selectProjectPreview}
          openEditor={(id) => confirmSwitch(() => openEditor(id))}
          summary={project && <Suspense fallback={<p role="status">Cargando actividad…</p>}>
            <ProjectDecisions key={project.id} projectId={project.id} navigate={(href) => confirmSwitch(() => navigate(href))}
              onExpired={library.sessionExpired} />
          </Suspense>}
        />
      )}

      {view === 'model' && project && (
        <ScenarioDirectory scenarios={library.scenarios} activeId={scenario?.id} disabled={disabled}
          select={selectScenario} duplicate={duplicateScenario}
        />
      )}

      {view === 'model' && scenario ? (
        <div className="project-library__execution">
          <span className="workshop-draft-status">
            {draftGuarded ? 'Actualización directa en pausa' : editing ? 'Cambios sin guardar' : 'Configuración guardada'}
          </span>
          <div className="resource-actions">
            <button
              type="button"
              className="button button--secondary"
              disabled={disabled || library.conflict || draftGuarded || !editing}
              onClick={() => { void library.updateScenario(() => ({ name: draftName.trim(), config: configured() })) }}
            >
              <Save size={16} aria-hidden="true" /> Guardar cambios
            </button>
            <button
              type="button"
              className="button button--primary"
              disabled={disabled || library.conflict || draftGuarded || editing}
              onClick={() => { void library.runStored() }}
            >
              <Play size={16} aria-hidden="true" /> Ejecutar y guardar
            </button>
          </div>
        </div>
      ) : null}

      {view === 'model' && project && !validDraft && (
        <p className="workshop-invalid">Corrige los parámetros del modelo para guardar un escenario.</p>
      )}

      <div className="project-library__feedback">
        <span role="status">{library.pending || library.notice}</span>
        <span role="alert" className="workspace-alert">{library.error}</span>
        {library.conflict && scenario ? (
          <button type="button" className="button button--secondary" disabled={disabled}
            onClick={() => confirmSwitch(library.reloadScenario)}>
            <RotateCcw size={16} aria-hidden="true" /> Recargar escenario
          </button>
        ) : null}
      </div>

      {view === 'compare' && project ? (
        <Suspense fallback={<p className="project-library__empty" role="status">Cargando comparación…</p>}>
          <RunComparison
            key={`${user.id}:${project.id}`}
            projectId={project.id}
            projectName={project.name}
            revision={library.runsRevision}
            disabled={disabled}
            onSessionExpired={library.sessionExpired}
            search={comparisonSearch}
            navigateSelection={changeComparisonSelection}
            navigate={navigate}
          />
        </Suspense>
      ) : null}
      {view === 'compare' && !project && <p className="project-library__empty">Selecciona el proyecto que contiene las ejecuciones.</p>}

      {dialog ? (
        <WorkspaceDialog title={dialog.title} blocked={Boolean(library.pending)} onClose={() => setDialog(null)}>
          <form className="workspace-dialog__form" onSubmit={(event) => { void submit(event) }}>
              <fieldset disabled={Boolean(library.pending)} className="workspace-dialog__fields">
                {'field' in dialog ? (
                  <div className="field">
                    <label htmlFor="resource-name">{dialog.field}</label>
                    <input id="resource-name" name="resource-name" defaultValue={dialog.initial} maxLength={100}
                      data-initial-focus required onChange={() => { if (dialogError) setDialogError('') }}
                    />
                  </div>
                ) : <p>{dialog.description}</p>}
                <p role="alert" className="workspace-alert">{dialogError || library.error}</p>
                <div className="workspace-dialog__actions">
                  <button type="button" className="button button--secondary"
                    data-initial-focus={'field' in dialog ? undefined : ''}
                    onClick={(event) => event.currentTarget.closest('dialog')?.close()}
                  >Cancelar</button>
                  <button className={'destructive' in dialog && dialog.destructive ? 'button button--destructive' : 'button button--primary'} type="submit">
                    {library.pending || dialog.submit}
                  </button>
                </div>
              </fieldset>
          </form>
        </WorkspaceDialog>
      ) : null}
    </section>
  )
}
