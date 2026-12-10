import type { SimulationRequest, SimulationResult } from './simulation'
import type { QueuePoint } from './clinicDemo'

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
  scenario_name: string
  horizon_minutes: number
  replications: number
  summary: SimulationResult['summary']
}

export type RunDetail = SavedRun & {
  config: SimulationRequest
  result: SimulationResult
}

export type RunLocation = { projectId: string; scenarioId: string; runId: string }

export type RunQueue = {
  queue: { station_id: string; points: QueuePoint[] }
  replication: number
  seed: number
  horizon_minutes: number
}

export type AssistantStatus = { enabled: boolean; model: string | null }

type AssistantProvenance = { model: string; prompt_version: string }

export type AssistantDraft = AssistantProvenance & (
  | { config: SimulationRequest; clarification: null }
  | { config: null; clarification: string }
)

export type AssistantObservationReference = {
  metric: 'throughput' | 'completed' | 'pending' | 'mean_wait' | 'mean_total' | 'utilization' | 'mean_queue' | 'max_queue'
  station_id: string | null
}

export type AssistantExplanation = AssistantProvenance & {
  observations: { label: string; value: number; unit: string; reference?: AssistantObservationReference | null }[]
  inference: string | null
  proposals: { label: string; detail: string }[]
}

export type RunChoice = {
  id: string
  scenario_id: string
  scenario_name: string
  scenario_version_id: string
  created_at: string
  engine_version: string
  seed: number
  horizon_minutes: number
  replications: number
  throughput_per_hour: number
}

export type DecisionCard = {
  id: string
  title: string
  conclusion: string | null
  pinned: boolean
  created_at: string
  baseline_run_id: string | null
  alternative_run_id: string | null
}

export type DecisionSummary = {
  latest_run: RunChoice | null
  latest_run_is_current: boolean | null
  pinned: DecisionCard | null
}

export type ComparisonValues = {
  baseline: number | null
  alternative: number | null
  delta: number | null
}

export type ComparisonMetricKey =
  | 'throughput_per_hour' | 'admitted' | 'completed' | 'pending' | 'mean_wait_minutes' | 'mean_time_in_system_minutes'

export type RunComparisonResult = {
  baseline: RunChoice
  alternative: RunChoice
  baseline_config: SimulationRequest
  alternative_config: SimulationRequest
  baseline_seeds: number[]
  alternative_seeds: number[]
  baseline_throughput_sd: number | null
  alternative_throughput_sd: number | null
  metrics: (ComparisonValues & { key: ComparisonMetricKey })[]
  stations: {
    id: string
    baseline_name: string | null
    alternative_name: string | null
    mean_queue_length: ComparisonValues
    max_queue_length: ComparisonValues
    utilization_percent: ComparisonValues
  }[]
  uncertainty: {
    method: 'paired_t' | 'welch_t' | 'descriptive'
    reason: 'different_horizon' | 'different_engine' | 'few_replications' | 'overlapping_seeds' | 'zero_variability' | null
    lower: number | null
    upper: number | null
    confidence_level: number | null
  }
}

export type CapacitySweep = {
  scenario_version_id: string
  engine_version: string
  station_id: string
  station_name: string
  baseline_capacity: number
  variants: {
    capacity: number
    result: SimulationResult
    throughput_comparison: RunComparisonResult['uncertainty'] | null
  }[]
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

async function request<T>(path: string, signal: AbortSignal, options: RequestInit = {}, timeoutMs = 25_000): Promise<T> {
  const controller = new AbortController()
  const cancel = () => controller.abort()
  if (signal.aborted) cancel()
  signal.addEventListener('abort', cancel, { once: true })
  const timeout = setTimeout(cancel, timeoutMs)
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
  assistantStatus: (signal: AbortSignal) =>
    request<AssistantStatus>('/api/assistant/status', signal),
  draftWithAssistant: (description: string, signal: AbortSignal) =>
    request<AssistantDraft>('/api/assistant/drafts', signal, body('POST', { description }), 32_000),
  explainRun: (projectId: string, runId: string, signal: AbortSignal) =>
    request<AssistantExplanation>(
      `${project(projectId)}/runs/${encodeURIComponent(runId)}/explanation`, signal, { method: 'POST' }, 32_000,
    ),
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
  sweepCapacity: (projectId: string, scenarioId: string, stationId: string, capacities: number[], signal: AbortSignal) =>
    request<CapacitySweep>(`${scenario(projectId, scenarioId)}/experiments/capacity`, signal,
      body('POST', { station_id: stationId, capacities })),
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
  listProjectRuns: (projectId: string, signal: AbortSignal, before?: string) =>
    request<RunChoice[]>(`${project(projectId)}/runs${before ? `?before=${encodeURIComponent(before)}` : ''}`, signal),
  getProjectRunChoices: (projectId: string, runIds: readonly string[], signal: AbortSignal) => {
    const query = new URLSearchParams()
    for (const id of runIds) query.append('run_id', id)
    return request<RunChoice[]>(`${project(projectId)}/runs?${query}`, signal)
  },
  compareRuns: (projectId: string, baselineId: string, alternativeId: string, signal: AbortSignal) =>
    request<RunComparisonResult>(`${project(projectId)}/comparisons`, signal, body('POST', {
      baseline_run_id: baselineId,
      alternative_run_id: alternativeId,
    })),
  getDecisionSummary: (projectId: string, signal: AbortSignal) =>
    request<DecisionSummary>(`${project(projectId)}/decisions`, signal),
  getDecision: (projectId: string, decisionId: string, signal: AbortSignal) =>
    request<DecisionCard>(`${project(projectId)}/decisions/${encodeURIComponent(decisionId)}`, signal),
  createDecision: (projectId: string, input: { title: string; conclusion: string; pin: boolean; baseline_run_id: string; alternative_run_id: string }, signal: AbortSignal) =>
    request<DecisionCard>(`${project(projectId)}/decisions`, signal, body('POST', input)),
  pinDecision: (projectId: string, decisionId: string, signal: AbortSignal) =>
    request<DecisionCard>(`${project(projectId)}/decisions/${encodeURIComponent(decisionId)}/pin`, signal, { method: 'PUT' }),
  run: (projectId: string, current: Scenario, signal: AbortSignal) =>
    request<RunDetail>(runs(projectId, current.id), signal, {
      method: 'POST',
      ...precondition(current.scenario_version_id),
    }),
  getRun: (projectId: string, scenarioId: string, runId: string, signal: AbortSignal) =>
    request<RunDetail>(`${runs(projectId, scenarioId)}/${encodeURIComponent(runId)}`, signal),
  getRunQueue: (run: RunLocation, stationId: string, replication: number, signal: AbortSignal) => {
    const query = new URLSearchParams({ station_id: stationId, replication: String(replication) })
    return request<RunQueue>(`${runs(run.projectId, run.scenarioId)}/${encodeURIComponent(run.runId)}/queue?${query}`, signal)
  },
}
