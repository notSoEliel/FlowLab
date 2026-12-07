import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { exampleModel } from './simulation'
import {
  readRecentProjects, readWorkspaceDraft, recordRecentProject, removeRecentProject,
  removeWorkspaceDraft, workspaceDraftKey, writeWorkspaceDraft,
} from './workspaceMemory'
import type { DraftScope, StoredDraft } from './workspaceMemory'

const scope: DraftScope = { accountId: 'account', projectId: 'project', scenarioId: 'baseline' }

function sample(): StoredDraft {
  const model = exampleModel()
  model.horizon = ''
  model.stations[1]!.capacity = ''
  model.stations[1]!.service.time = 'incompleto'
  return { model, selectedId: 'consulta', baseVersion: 'saved-version', updatedAt: 17 }
}

const values = new Map<string, string>()
const storage = {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => values.set(key, value),
  removeItem: (key: string) => values.delete(key),
}

beforeEach(() => {
  values.clear()
  vi.stubGlobal('window', { localStorage: storage })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('workspace drafts', () => {
  it('round trips raw edits and keeps saved and new scenarios independent', () => {
    const draft = sample()
    const newScenario = { accountId: scope.accountId, projectId: scope.projectId }
    expect(writeWorkspaceDraft(scope, draft)).toBe(true)
    expect(writeWorkspaceDraft(newScenario, { ...draft, baseVersion: null })).toBe(true)
    expect(readWorkspaceDraft(scope)).toEqual({ value: draft, available: true })
    expect(readWorkspaceDraft(newScenario).value?.baseVersion).toBeNull()
    for (const other of [
      { ...scope, accountId: 'another-account' },
      { ...scope, projectId: 'another-project' },
      { ...scope, scenarioId: 'another-scenario' },
    ]) {
      expect(readWorkspaceDraft(other)).toEqual({ value: null, available: true })
    }
    expect(removeWorkspaceDraft(scope)).toBe(true)
    expect(readWorkspaceDraft(scope).value).toBeNull()
    expect(readWorkspaceDraft(newScenario).value?.model.horizon).toBe('')
  })

  it('uses a versioned key without delimiter collisions', () => {
    const left = { accountId: 'account:1', projectId: 'project', scenarioId: 'scenario' }
    const right = { accountId: 'account', projectId: '1:project', scenarioId: 'scenario' }
    const key = workspaceDraftKey(left)
    expect(key).toContain('v1')
    expect(key).not.toBe(workspaceDraftKey(right))
    expect(key).not.toBe(workspaceDraftKey({ ...left, scenarioId: undefined }))
    values.set(key.replace('v1', 'v0'), JSON.stringify(sample()))
    expect(readWorkspaceDraft(left)).toEqual({ value: null, available: true })
  })

  it('ignores malformed JSON, missing fields, invalid distributions and nonfinite dates', () => {
    const draft = sample()
    const invalid = [
      '{',
      JSON.stringify({ ...draft, model: { ...draft.model, stations: [null] } }),
      JSON.stringify({ ...draft, selectedId: 1 }),
      JSON.stringify({ ...draft, baseVersion: {} }),
      JSON.stringify({ ...draft, model: { ...draft.model, arrivals: { enabled: true, limit: '40' } } }),
      JSON.stringify(draft).replace('"constant"', '"mystery"'),
      JSON.stringify(draft).replace('"updatedAt":17', '"updatedAt":1e999'),
    ]
    for (const text of invalid) {
      values.set(workspaceDraftKey(scope), text)
      expect(readWorkspaceDraft(scope)).toEqual({ value: null, available: true })
    }
  })
})

describe('recent project selections', () => {
  it('remembers the latest selection and keeps another account separate', () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(10)
    expect(recordRecentProject('account', 'clinic', 'baseline')).toBe(true)
    expect(recordRecentProject('other', 'clinic', 'other-version')).toBe(true)
    clock.mockReturnValue(30)
    expect(recordRecentProject('account', 'clinic', 'alternative')).toBe(true)
    expect(recordRecentProject('account', 'blank-project')).toBe(true)
    expect(readRecentProjects('account')).toEqual({ value: {
      clinic: { scenarioId: 'alternative', openedAt: 30 }, 'blank-project': { openedAt: 30 },
    }, available: true })
    expect(removeRecentProject('account', 'clinic')).toBe(true)
    expect(readRecentProjects('account').value).toEqual({ 'blank-project': { openedAt: 30 } })
    expect(readRecentProjects('other').value.clinic?.scenarioId).toBe('other-version')
  })

  it('retains the newest twenty projects and ignores corrupted entries', () => {
    const clock = vi.spyOn(Date, 'now')
    for (let index = 0; index <= 20; index += 1) {
      clock.mockReturnValue(index)
      expect(recordRecentProject('account', `project-${index}`)).toBe(true)
    }
    expect(readRecentProjects('account').value['project-0']).toBeUndefined()
    expect(readRecentProjects('account').value['project-20']).toEqual({ openedAt: 20 })
    expect(Object.keys(readRecentProjects('account').value)).toHaveLength(20)

    const key = [...values.keys()][0]!
    values.set(key, JSON.stringify({
      good: { openedAt: 30, scenarioId: 'baseline' },
      'missing-time': { scenarioId: 'alternative' },
      'malformed-scenario': { openedAt: 4, scenarioId: true },
    }))
    expect(readRecentProjects('account')).toEqual({ value: {
      good: { openedAt: 30, scenarioId: 'baseline' },
    }, available: true })
  })
})

describe('browser storage failures', () => {
  it('has no import-time browser access and reports unavailable storage after a denied access', async () => {
    const getter = vi.fn(() => { throw new DOMException('denied', 'SecurityError') })
    vi.stubGlobal('window', Object.defineProperty({}, 'localStorage', { get: getter }))
    vi.resetModules()
    await import('./workspaceMemory')
    expect(getter).not.toHaveBeenCalled()
    expect(readWorkspaceDraft(scope)).toEqual({ value: null, available: false })
    expect(readRecentProjects('account')).toEqual({ value: {}, available: false })
    expect(writeWorkspaceDraft(scope, sample())).toBe(false)
    expect(removeWorkspaceDraft(scope)).toBe(false)
    expect(recordRecentProject('account', 'project')).toBe(false)
    expect(removeRecentProject('account', 'project')).toBe(false)
  })

  it('reports failed writes on quota or disabled storage without erasing persisted drafts', () => {
    const draft = sample()
    expect(writeWorkspaceDraft(scope, draft)).toBe(true)
    vi.stubGlobal('window', { localStorage: {
      ...storage,
      setItem: () => { throw new DOMException('quota', 'QuotaExceededError') },
    } })
    expect(writeWorkspaceDraft(scope, { ...draft, selectedId: 'alta' })).toBe(false)
    expect(recordRecentProject('account', 'project')).toBe(false)
    expect(readWorkspaceDraft(scope)).toEqual({ value: draft, available: true })

    vi.stubGlobal('window', undefined)
    expect(readWorkspaceDraft(scope)).toEqual({ value: null, available: false })
    expect(readRecentProjects('account')).toEqual({ value: {}, available: false })
  })
})
