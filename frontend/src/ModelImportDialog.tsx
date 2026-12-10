import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { DraftStation } from './Assistant'
import { SimulationParameterFields } from './fields'
import { modelFileBytesLimit, parseModelFile } from './modelExchange'
import { fromSimulationRequest, moveStation, toSimulationRequest } from './simulation'
import type { ModelDraft, SimulationRequest } from './simulation'
import { WorkspaceDialog } from './WorkspaceDialog'
import { WorkspaceError, workspaceApi } from './workspaceApi'
import type { Project, Scenario } from './workspaceApi'
import './model-exchange.css'

export default function ModelImportDialog({ projects, accountId, canOpen, onClose, onSignIn, onSave, onOpen, onExpired, onNewProject }: {
  projects: Project[] | null
  accountId?: string
  canOpen: boolean
  onClose: () => void
  onSignIn: () => void
  onSave: (projectId: string, created: Scenario) => void
  onOpen: (projectId: string, created: Scenario) => void
  onExpired: () => void
  onNewProject: (project: Project) => void
}) {
  const id = useId()
  const [preview, setPreview] = useState<{ file: string; draft: ModelDraft } | null>(null)
  const [saved, setSaved] = useState<{ projectId: string; scenario: Scenario } | null>(null)
  const [feedback, setFeedback] = useState('')
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)
  const readVersion = useRef(0)
  const saveRequest = useRef<AbortController | null>(null)
  const previewHeading = useRef<HTMLHeadingElement>(null)
  const savedHeading = useRef<HTMLHeadingElement>(null)

  useEffect(() => () => {
    readVersion.current++
    saveRequest.current?.abort()
  }, [])

  useEffect(() => { if (preview?.file) previewHeading.current?.focus() }, [preview?.file])
  useEffect(() => { if (saved) savedHeading.current?.focus() }, [saved])

  async function read(file: File) {
    const revision = ++readVersion.current
    setReading(true)
    setFeedback('')
    try {
      if (file.size > modelFileBytesLimit) throw new Error('El archivo supera 64 KiB. Elige un JSON de configuración más pequeño.')
      const bytes = await file.arrayBuffer()
      let text: string
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
      } catch {
        throw new Error('El archivo debe usar UTF-8. Vuelve a guardarlo en ese formato.')
      }
      const config = parseModelFile(text)
      if (readVersion.current !== revision) return
      const title = file.name.replace(/\.json$/i, '').trim() || 'Modelo importado'
      setPreview({ file: file.name, draft: fromSimulationRequest(Array.from(title).slice(0, 100).join(''), config) })
    } catch (error) {
      if (readVersion.current === revision) setFeedback(error instanceof Error ? error.message : 'No se pudo leer el archivo. Elige otro JSON.')
    } finally {
      if (readVersion.current === revision) setReading(false)
    }
  }

  function edit(changes: Partial<ModelDraft>) {
    setPreview((current) => current && { ...current, draft: { ...current.draft, ...changes } })
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!preview || !accountId || saveRequest.current || reading || saved) return
    const fields = new FormData(event.currentTarget)
    const projectId = String(fields.get('project') ?? '')
    const projectName = projects?.length === 0 ? String(fields.get('projectName') ?? '').trim() : ''
    if (!projectName && !projects?.some(({ id }) => id === projectId)) {
      setFeedback('Elige el proyecto donde quieres guardar la copia.')
      return
    }

    let config: SimulationRequest
    try {
      config = toSimulationRequest(preview.draft)
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Revisa los valores del modelo.')
      return
    }

    const controller = new AbortController()
    saveRequest.current = controller
    setFeedback('')
    setSaving(true)
    try {
      const session = await workspaceApi.session(controller.signal)
      if (controller.signal.aborted) return
      if (session.user?.id !== accountId) {
        onExpired()
        return
      }
      if (projectName) {
        const project = await workspaceApi.createProject(projectName, controller.signal)
        if (!controller.signal.aborted) onNewProject(project)
        return
      }
      const created = await workspaceApi.createScenario(projectId, preview.draft.name.trim(), config, controller.signal)
      if (!controller.signal.aborted) {
        onSave(projectId, created)
        setSaved({ projectId, scenario: created })
      }
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof WorkspaceError && error.status === 401) onExpired()
      else setFeedback(error instanceof Error ? error.message : 'No se pudo guardar la copia. Vuelve a intentarlo.')
    } finally {
      saveRequest.current = null
      if (!controller.signal.aborted) setSaving(false)
    }
  }

  return (
    <WorkspaceDialog title="Importar modelo" className="model-import" blocked={saving} onClose={onClose}>
      {saved ? <div className="model-import__body">
        <h3 ref={savedHeading} tabIndex={-1}>Escenario guardado</h3>
        <p>{saved.scenario.name} está disponible en el proyecto seleccionado.</p>
        {canOpen ? <button type="button" className="button button--primary" onClick={(event) => {
          event.currentTarget.closest('dialog')?.close()
          onOpen(saved.projectId, saved.scenario)
        }}>Abrir escenario importado</button> : <p>Conserva primero los cambios del editor y abre la copia desde Proyectos.</p>}
      </div> : <form className="model-import__body" onSubmit={(event) => void save(event)}>
        <fieldset className="model-import__fields" disabled={saving}>
          <div className="field">
            <label htmlFor={`${id}-file`}>Archivo de configuración JSON</label>
            <input id={`${id}-file`} data-initial-focus type="file" accept=".json,application/json" aria-describedby={`${id}-limit`}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (file) void read(file)
              }} />
            <span className="experiment-note" id={`${id}-limit`}>Hasta 64 KiB.</span>
          </div>
          <p role="status" className="model-import__status">{reading ? 'Leyendo el archivo…' : saving ? 'Guardando el escenario…' : ''}</p>
          {preview && <section className="model-import__preview" aria-labelledby={`${id}-preview`}>
            <h3 id={`${id}-preview`} ref={previewHeading} tabIndex={-1}>Revisar configuración</h3>
            <p className="model-import__file">{preview.file} · {preview.draft.stations.length} estaciones</p>
            <div className="field">
              <label htmlFor={`${id}-name`}>Nombre del escenario importado</label>
              <input id={`${id}-name`} value={preview.draft.name} required maxLength={100}
                onChange={(event) => edit({ name: event.currentTarget.value })} />
            </div>
            <SimulationParameterFields draft={preview.draft} update={edit} />
            <ol className="assistant-review__stations" aria-label="Estaciones de la importación">
              {preview.draft.stations.map((station, index, stations) => <li key={station.id}>
                <DraftStation station={station} index={index} total={stations.length}
                  update={(updated) => edit({ stations: stations.map((item) => item.id === updated.id ? updated : item) })}
                  move={(step) => edit({ stations: moveStation(stations, station.id, step) })} />
              </li>)}
            </ol>
            {accountId && projects?.length === 0 ? <div className="field">
              <label htmlFor={`${id}-project`}>Nombre del proyecto nuevo</label>
              <input id={`${id}-project`} name="projectName" maxLength={100} required />
              <p>Después de crearlo podrás elegirlo como destino de esta copia.</p>
            </div> : accountId ? <div className="field">
              <label htmlFor={`${id}-project`}>Proyecto de destino</label>
              <select id={`${id}-project`} name="project" required disabled={!projects?.length}>
                <option value="">{projects === null ? 'Cargando proyectos…' : 'Elige un proyecto'}</option>
                {projects?.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
              </select>
            </div> : <p>Inicia sesión para guardar este modelo como un escenario nuevo.</p>}
          </section>}
          {feedback && <p role="alert" className="run-error">{feedback}</p>}
          {preview && <div className="workspace-dialog__actions">
            {accountId ? <button type="submit" className="button button--primary" disabled={reading || projects === null}>
              {projects?.length === 0 ? 'Crear proyecto' : 'Guardar como escenario nuevo'}</button>
              : <button type="button" className="button button--primary" onClick={onSignIn}>Iniciar sesión para guardar</button>}
          </div>}
        </fieldset>
      </form>}
    </WorkspaceDialog>
  )
}
