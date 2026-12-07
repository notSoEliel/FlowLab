import { useRef, useState } from 'react'
import type { ModelDraft } from './simulation'
import { readWorkspaceDraft, removeWorkspaceDraft, writeWorkspaceDraft } from './workspaceMemory'
import type { DraftScope, StoredDraft } from './workspaceMemory'

type Receipt = { scope: DraftScope; updatedAt: number }
type Slot = {
  scope: DraftScope
  currentVersion: string | null
  baseVersion: string | null
  pending: StoredDraft | null
  updatedAt: number | null
  warning: 'unavailable' | 'other-tab' | null
  recovered: boolean
  persisted: boolean
}

export function removeDraftIfCurrent(receipt: Receipt | null) {
  if (!receipt) return
  const latest = readWorkspaceDraft(receipt.scope)
  if (latest.value?.updatedAt === receipt.updatedAt) removeWorkspaceDraft(receipt.scope)
}

export function useEditorRecovery() {
  const current = useRef<Slot | null>(null)
  const [slot, setSlot] = useState<Slot | null>(null)

  function replace(next: Slot | null) {
    current.current = next
    setSlot(next)
  }

  function enter(scope: DraftScope | null, version: string | null = null) {
    if (!scope) {
      replace(null)
      return false
    }
    const { value, available } = readWorkspaceDraft(scope)
    replace({
      scope,
      currentVersion: version,
      baseVersion: version,
      pending: value,
      updatedAt: value?.updatedAt ?? null,
      warning: available ? null : 'unavailable',
      recovered: false,
      persisted: false,
    })
    return Boolean(value)
  }

  function persist(model: ModelDraft, selectedId: string) {
    const active = current.current
    if (!active || active.pending) return
    const latest = readWorkspaceDraft(active.scope)
    if (!latest.available) {
      replace({ ...active, warning: 'unavailable', persisted: false })
      return
    }
    const storedAt = latest.value?.updatedAt ?? null
    if (storedAt !== null && storedAt !== active.updatedAt) {
      replace({ ...active, warning: 'other-tab', persisted: false })
      return
    }
    const updatedAt = Math.max(Date.now(), (active.updatedAt ?? 0) + 1)
    if (!writeWorkspaceDraft(active.scope, { model, selectedId, baseVersion: active.baseVersion, updatedAt })) {
      replace({ ...active, warning: 'unavailable', persisted: false })
      return
    }
    replace({ ...active, updatedAt, warning: null, persisted: true })
  }

  function retake() {
    const active = current.current
    if (!active?.pending) return null
    const latest = readWorkspaceDraft(active.scope)
    if (latest.available && latest.value?.updatedAt !== active.pending.updatedAt) {
      enter(active.scope, active.currentVersion)
      return null
    }
    const recovered = active.pending
    replace({
      ...active,
      baseVersion: recovered.baseVersion,
      pending: null,
      recovered: true,
      persisted: latest.available,
      warning: latest.available ? null : 'unavailable',
    })
    return recovered
  }

  function discard() {
    const active = current.current
    if (!active?.pending) return false
    const latest = readWorkspaceDraft(active.scope)
    if (latest.available && latest.value?.updatedAt !== active.pending.updatedAt) {
      enter(active.scope, active.currentVersion)
      return false
    }
    const removed = latest.available && removeWorkspaceDraft(active.scope)
    replace({
      ...active,
      baseVersion: active.currentVersion,
      pending: null,
      updatedAt: removed ? null : active.updatedAt,
      warning: removed ? null : 'unavailable',
      recovered: false,
      persisted: false,
    })
    return true
  }

  function receipt(): Receipt | null {
    const active = current.current
    return active?.persisted && active.updatedAt !== null
      ? { scope: active.scope, updatedAt: active.updatedAt }
      : null
  }

  return {
    slot,
    enter,
    persist,
    retake,
    discard,
    receipt,
    conflict: Boolean(slot && (slot.pending ? slot.pending.baseVersion : slot.baseVersion) !== slot.currentVersion),
  }
}
