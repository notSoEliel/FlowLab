import type { SimulationRequest, SimulationResult } from './simulation'

export type Account = { id: string; email: string }

export type Project = {
  id: string
  name: string
  created_at: string
  updated_at: string
}

export type Scenario = Project & {
  config: SimulationRequest
  scenario_version_id?: string
}

export type SavedRun = {
  id: string
  created_at: string
  engine_version: string
  scenario_version_id: string
  seed: number
  summary: SimulationResult['summary']
}

export type RunDetail = SavedRun & {
  config: SimulationRequest
  result: SimulationResult
}

export class WorkspaceError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

const messages: Partial<Record<number, string>> = {
  401: 'Tu sesión terminó. Vuelve a iniciar sesión para acceder a tus proyectos.',
  404: 'El recurso ya no está disponible. Vuelve a cargar la lista.',
  409: 'El escenario cambió en otra sesión. Recárgalo antes de continuar.',
  422: 'Revisa los datos ingresados e inténtalo de nuevo.',
  429: 'Hay demasiados intentos. Espera un momento y vuelve a intentar.',
  503: 'El espacio de proyectos está temporalmente fuera de servicio.',
}

async function request<T>(path: string, signal: AbortSignal, options: RequestInit = {}): Promise<T> {
  const controller = new AbortController()
  const cancel = () => controller.abort()
  if (signal.aborted) cancel()
  signal.addEventListener('abort', cancel, { once: true })
  const timeout = setTimeout(cancel, 25_000)
  try {
    let response: Response
    const headers = new Headers(options.headers)
    if (typeof options.body === 'string') headers.set('Content-Type', 'application/json')
    try {
      response = await fetch(path, { ...options, headers, signal: controller.signal })
    } catch {
      throw new Error(controller.signal.aborted
        ? 'La solicitud se interrumpió. Vuelve a intentar.'
        : 'No se pudo conectar con el espacio de proyectos.')
    }
    if (!response.ok) {
      let message = messages[response.status] ?? 'No se pudo completar la operación.'
      if (path === '/api/auth/login' && response.status === 401) message = 'El correo o la contraseña no coinciden.'
      if (path === '/api/auth/register' && response.status === 409) message = 'Ya existe una cuenta con ese correo.'
      throw new WorkspaceError(response.status, message)
    }
    return response.status === 204 ? undefined as T : await response.json() as T
  } finally {
    clearTimeout(timeout)
    signal.removeEventListener('abort', cancel)
  }
}

function body(method: 'POST' | 'PATCH', payload: object, version?: string): RequestInit {
  return {
    method,
    body: JSON.stringify(payload),
    ...precondition(version),
  }
}

function precondition(version?: string): Pick<RequestInit, 'headers'> {
  return version ? { headers: { 'X-FlowLab-Scenario-Version': version } } : {}
}

const projects = '/api/projects'
const project = (id: string) => `${projects}/${encodeURIComponent(id)}`
const scenarios = (id: string) => `${project(id)}/scenarios`
const scenario = (projectId: string, id: string) => `${scenarios(projectId)}/${encodeURIComponent(id)}`
const runs = (projectId: string, scenarioId: string) => `${scenario(projectId, scenarioId)}/runs`

export const workspaceApi = {
  session: (signal: AbortSignal) => request<{ user: Account | null }>('/api/auth/session', signal),
  authenticate: (mode: 'login' | 'register', email: string, password: string, signal: AbortSignal) =>
    request<{ user: Account }>(`/api/auth/${mode}`, signal, body('POST', { email, password })),
  logout: (signal: AbortSignal) => request<void>('/api/auth/logout', signal, { method: 'POST' }),
  listProjects: (signal: AbortSignal) => request<Project[]>(projects, signal),
  createProject: (name: string, signal: AbortSignal) =>
    request<Project>(projects, signal, body('POST', { name })),
  renameProject: (id: string, name: string, signal: AbortSignal) =>
    request<Project>(project(id), signal, body('PATCH', { name })),
  removeProject: (id: string, signal: AbortSignal) =>
    request<void>(project(id), signal, { method: 'DELETE' }),
  listScenarios: (projectId: string, signal: AbortSignal) =>
    request<Scenario[]>(scenarios(projectId), signal),
  createScenario: (projectId: string, name: string, config: SimulationRequest, signal: AbortSignal) =>
    request<Scenario>(scenarios(projectId), signal, body('POST', { name, config })),
  updateScenario: (
    projectId: string,
    current: Scenario,
    changes: { name?: string; config?: SimulationRequest },
    signal: AbortSignal,
  ) => request<Scenario>(scenario(projectId, current.id), signal, body('PATCH', changes, current.scenario_version_id)),
  removeScenario: (projectId: string, id: string, signal: AbortSignal) =>
    request<void>(scenario(projectId, id), signal, { method: 'DELETE' }),
  listRuns: (projectId: string, scenarioId: string, signal: AbortSignal) =>
    request<SavedRun[]>(runs(projectId, scenarioId), signal),
  run: (projectId: string, current: Scenario, signal: AbortSignal) =>
    request<RunDetail>(runs(projectId, current.id), signal, {
      method: 'POST',
      ...precondition(current.scenario_version_id),
    }),
  getRun: (projectId: string, scenarioId: string, runId: string, signal: AbortSignal) =>
    request<RunDetail>(`${runs(projectId, scenarioId)}/${encodeURIComponent(runId)}`, signal),
}
