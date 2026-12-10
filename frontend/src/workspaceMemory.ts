import type { DraftDistribution, ModelDraft, StationDraft } from './simulation'

export type DraftScope = { accountId: string; projectId: string; scenarioId?: string }

export type StoredDraft = {
  model: ModelDraft
  selectedId: string
  baseVersion: string | null
  updatedAt: number
}

type RecentProject = { scenarioId?: string; openedAt: number }
export type RecentProjects = Record<string, RecentProject>

type StorageRead<T> = { value: T; available: boolean }

const maxRecentProjects = 20

export function workspaceDraftKey({ accountId, projectId, scenarioId }: DraftScope): string {
  return `flowlab:workspace-draft:v1:${JSON.stringify([accountId, projectId, scenarioId ?? null])}`
}

function recentProjectsKey(accountId: string): string {
  return `flowlab:recent-projects:v1:${JSON.stringify(accountId)}`
}

function withStorage<T>(access: (storage: Storage) => T, fallback: T): T {
  try {
    return typeof window !== 'undefined' ? access(window.localStorage) : fallback
  } catch {
    return fallback
  }
}

function readJson(key: string): StorageRead<unknown> {
  return withStorage((storage): StorageRead<unknown> => {
    const raw = storage.getItem(key)
    try {
      return { value: raw === null ? null : JSON.parse(raw), available: true }
    } catch {
      return { value: null, available: true }
    }
  }, { value: null, available: false })
}

function writeJson(key: string, value: StoredDraft | RecentProjects): boolean {
  return withStorage((storage) => {
    storage.setItem(key, JSON.stringify(value))
    return true
  }, false)
}

function removeItem(key: string): boolean {
  return withStorage((storage) => {
    storage.removeItem(key)
    return true
  }, false)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function isDraftDistribution(value: unknown): value is DraftDistribution {
  return isRecord(value) && (value.kind === 'constant' || value.kind === 'exponential') &&
    typeof value.time === 'string'
}

function isStationDraft(value: unknown): value is StationDraft {
  return isRecord(value) && typeof value.id === 'string' && typeof value.name === 'string' &&
    typeof value.capacity === 'string' && isDraftDistribution(value.service)
}

function isModelDraft(value: unknown): value is ModelDraft {
  return isRecord(value) && typeof value.name === 'string' && typeof value.horizon === 'string' &&
    typeof value.seed === 'string' && typeof value.replications === 'string' &&
    isRecord(value.arrivals) && typeof value.arrivals.enabled === 'boolean' &&
    (value.arrivals.disabledLimit === undefined || (typeof value.arrivals.disabledLimit === 'number' &&
      Number.isInteger(value.arrivals.disabledLimit) && value.arrivals.disabledLimit >= 0 && value.arrivals.disabledLimit <= 5000)) &&
    typeof value.arrivals.limit === 'string' && isDraftDistribution(value.arrivals.interval) &&
    Array.isArray(value.stations) && value.stations.every(isStationDraft)
}

function isStoredDraft(value: unknown): value is StoredDraft {
  return isRecord(value) && isModelDraft(value.model) && typeof value.selectedId === 'string' &&
    (value.baseVersion === null || typeof value.baseVersion === 'string') && isTimestamp(value.updatedAt)
}

function isRecentProject(value: unknown): value is RecentProject {
  return isRecord(value) && isTimestamp(value.openedAt) &&
    (value.scenarioId === undefined || typeof value.scenarioId === 'string')
}

export function readWorkspaceDraft(scope: DraftScope): StorageRead<StoredDraft | null> {
  const { value, available } = readJson(workspaceDraftKey(scope))
  return { value: isStoredDraft(value) ? value : null, available }
}

export function writeWorkspaceDraft(scope: DraftScope, value: StoredDraft): boolean {
  return isStoredDraft(value) && writeJson(workspaceDraftKey(scope), value)
}

export function removeWorkspaceDraft(scope: DraftScope): boolean {
  return removeItem(workspaceDraftKey(scope))
}

export function readRecentProjects(accountId: string): StorageRead<RecentProjects> {
  const { value, available } = readJson(recentProjectsKey(accountId))
  if (!isRecord(value)) return { value: {}, available }
  const entries = Object.entries(value)
    .filter((entry): entry is [string, RecentProject] => isRecentProject(entry[1]))
    .sort((left, right) => right[1].openedAt - left[1].openedAt)
    .slice(0, maxRecentProjects)
  return { value: Object.fromEntries(entries), available }
}

export function recordRecentProject(accountId: string, projectId: string, scenarioId?: string): boolean {
  const { value, available } = readRecentProjects(accountId)
  if (!available) return false
  const entries: [string, RecentProject][] = [
    [projectId, { scenarioId, openedAt: Date.now() }],
    ...Object.entries(value).filter(([id]) => id !== projectId),
  ]
  return writeJson(recentProjectsKey(accountId), Object.fromEntries(entries.slice(0, maxRecentProjects)))
}

export function removeRecentProject(accountId: string, projectId: string): boolean {
  const { value, available } = readRecentProjects(accountId)
  if (!available) return false
  if (!Object.hasOwn(value, projectId)) return true
  const remaining = Object.entries(value).filter(([id]) => id !== projectId)
  const key = recentProjectsKey(accountId)
  return remaining.length ? writeJson(key, Object.fromEntries(remaining)) : removeItem(key)
}
