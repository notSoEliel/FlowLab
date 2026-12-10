import { useEffect, useRef, useState } from 'react'
import type { SimulationRequest } from './simulation'
import { WorkspaceError, workspaceApi } from './workspaceApi'
import type { Project, Scenario, SavedRun, RunDetail } from './workspaceApi'

export function useProjectLibrary({
  clearDraft, loadScenario, showRun, expireSession,
}: {
  clearDraft: (projectId?: string, keepUnboundDraft?: boolean) => void
  loadScenario: (projectId: string, scenario: Scenario, reason: 'opened' | 'saved' | 'created') => void
  showRun: (run: RunDetail, historical: boolean, projectId: string, scenarioId: string) => void
  expireSession: () => void
}) {
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [scenarios, setScenarios] = useState<Scenario[]>([])
  const [history, setHistory] = useState<SavedRun[]>([])
  const [projectId, setProjectId] = useState('')
  const [scenarioId, setScenarioId] = useState('')
  const [pending, setPending] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [conflict, setConflict] = useState(false)
  const [runsRevision, setRunsRevision] = useState(0)
  const operation = useRef<AbortController | null>(null)
  const project = projects?.find((item) => item.id === projectId)
  const scenario = scenarios.find((item) => item.id === scenarioId)

  useEffect(() => () => operation.current?.abort(), [])

  function unbindScenario(nextProjectId?: string, keepUnboundDraft?: boolean) {
    clearDraft(nextProjectId, keepUnboundDraft)
    setScenarioId('')
    setHistory([])
    setConflict(false)
  }

  function reset() {
    operation.current?.abort()
    operation.current = null
    unbindScenario()
    setProjects(null)
    setScenarios([])
    setProjectId('')
    setPending('')
    setError('')
    setNotice('')
  }

  function sessionExpired() {
    reset()
    expireSession()
  }

  async function perform<T>(
    action: string,
    task: (signal: AbortSignal) => Promise<T>,
    finish: (result: T) => void,
  ): Promise<boolean> {
    if (operation.current) return false
    const controller = new AbortController()
    operation.current = controller
    setPending(action)
    setError('')
    setNotice('')
    try {
      const result = await task(controller.signal)
      if (controller.signal.aborted) return false
      finish(result)
      return true
    } catch (problem) {
      if (controller.signal.aborted) return false
      if (problem instanceof WorkspaceError && problem.status === 401) {
        sessionExpired()
      } else {
        if (problem instanceof WorkspaceError && (problem.status === 409 || problem.status === 412)) setConflict(true)
        setError(problem instanceof Error ? problem.message : 'No se pudo completar la operación.')
      }
      return false
    } finally {
      if (operation.current === controller) {
        operation.current = null
        setPending('')
      }
    }
  }

  function listProjects() {
    return perform('Cargando proyectos…', workspaceApi.listProjects, setProjects)
  }

  function chooseProject(id: string, refresh = false) {
    if (id === projectId && !refresh) return
    if (id === '') {
      unbindScenario()
      setProjectId('')
      setScenarios([])
      return
    }
    return perform('Cargando escenarios…', (signal) => workspaceApi.listScenarios(id, signal), (items) => {
      unbindScenario(id, !projectId)
      setProjectId(id)
      setScenarios(items)
    })
  }

  function createProject(name: string) {
    return perform('Creando proyecto…', (signal) => workspaceApi.createProject(name, signal), (created) => {
      setProjects((current) => [created, ...(current ?? [])])
      if (!projectId) {
        setProjectId(created.id)
        setScenarios([])
        clearDraft(created.id, true)
      }
      setNotice('Proyecto creado.')
    })
  }

  function renameProject(name: string) {
    return perform('Guardando nombre…', (signal) => workspaceApi.renameProject(projectId, name, signal), (updated) => {
      setProjects((current) => current?.map((item) => item.id === updated.id ? updated : item) ?? [updated])
      setNotice('Nombre del proyecto actualizado.')
    })
  }

  function removeProject() {
    return perform('Eliminando proyecto…', (signal) => workspaceApi.removeProject(projectId, signal), () => {
      setProjects((current) => current?.filter((item) => item.id !== projectId) ?? [])
      unbindScenario()
      setProjectId('')
      setScenarios([])
      setNotice('Proyecto eliminado.')
    })
  }

  function chooseScenario(id: string) {
    if (id === scenarioId) return
    if (id === '') {
      unbindScenario(projectId)
      return
    }
    const selected = scenarios.find((item) => item.id === id)
    if (!selected) return
    return perform('Cargando historial…', (signal) => workspaceApi.listRuns(projectId, id, signal), (runs) => {
      setScenarioId(id)
      setHistory(runs)
      setConflict(false)
      loadScenario(projectId, selected, 'opened')
    })
  }

  function reloadScenario() {
    if (!scenario) return
    return perform('Recargando escenario…', (signal) => Promise.all([
      workspaceApi.listScenarios(projectId, signal),
      workspaceApi.listRuns(projectId, scenario.id, signal),
    ]), ([items, runs]) => {
      const latest = items.find((item) => item.id === scenario.id)
      if (!latest) throw new Error('El escenario ya no está disponible.')
      setScenarios(items)
      setHistory(runs)
      setConflict(false)
      loadScenario(projectId, latest, 'opened')
      setNotice('Escenario recargado.')
    })
  }

  function createScenario(name: string, config: () => SimulationRequest, activate = true) {
    return perform('Guardando escenario…', (signal) => workspaceApi.createScenario(projectId, name, config(), signal), (created) => {
      setScenarios((current) => [created, ...current])
      if (activate) {
        setScenarioId(created.id)
        setHistory([])
        setConflict(false)
        loadScenario(projectId, created, 'created')
      }
      setNotice(activate ? 'Escenario guardado.' : 'Copia creada en la lista de escenarios.')
    })
  }

  function receiveImportedScenario(targetProjectId: string, created: Scenario) {
    if (targetProjectId === projectId) setScenarios((current) => [created, ...current.filter(({ id }) => id !== created.id)])
  }

  function updateScenario(changes: () => { name?: string; config?: SimulationRequest }, renamed?: (name: string) => void) {
    if (!scenario) return Promise.resolve(false)
    return perform('Guardando cambios…', (signal) => workspaceApi.updateScenario(projectId, scenario, changes(), signal), (updated) => {
      setScenarios((current) => current.map((item) => item.id === updated.id ? updated : item))
      setConflict(false)
      if (updated.name !== scenario.name) setRunsRevision((current) => current + 1)
      if (renamed) renamed(updated.name)
      else loadScenario(projectId, updated, 'saved')
      setNotice(renamed ? 'Nombre del escenario actualizado.' : 'Cambios guardados.')
    })
  }

  function removeScenario() {
    return perform('Eliminando escenario…', (signal) => workspaceApi.removeScenario(projectId, scenarioId, signal), () => {
      setScenarios((current) => current.filter((item) => item.id !== scenarioId))
      setRunsRevision((current) => current + 1)
      unbindScenario(projectId)
      setNotice('Escenario eliminado.')
    })
  }

  function runStored() {
    if (!scenario) return Promise.resolve(false)
    return perform('Ejecutando escenario guardado…', (signal) => workspaceApi.run(projectId, scenario, signal), (run) => {
      setHistory((current) => [run, ...current].slice(0, 100))
      setRunsRevision((current) => current + 1)
      showRun(run, false, projectId, scenario.id)
      setNotice('Ejecución guardada en el historial.')
    })
  }

  function openRun(id: string) {
    return perform('Cargando resultado…', (signal) => workspaceApi.getRun(projectId, scenarioId, id, signal), (run) => {
      showRun(run, true, projectId, scenarioId)
      setNotice('Resultado del historial abierto.')
    })
  }

  function logout() {
    return perform('Cerrando sesión…', workspaceApi.logout, () => {
      reset()
      expireSession()
    })
  }

  return {
    projects, scenarios, history, runsRevision, project, scenario, pending, error, notice, conflict,
    listProjects, chooseProject, createProject, renameProject, removeProject,
    chooseScenario, reloadScenario, createScenario, receiveImportedScenario, updateScenario, removeScenario,
    unbindScenario, runStored, openRun, logout, clearError: () => setError(''),
    receiveProjects: setProjects, reportError: setError, sessionExpired,
  }
}

export type ProjectLibrary = ReturnType<typeof useProjectLibrary>
