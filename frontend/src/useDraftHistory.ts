import { useRef, useState } from 'react'
import type { ModelDraft } from './simulation'

type EditorSnapshot = { model: ModelDraft; selectedId: string }
type Direction = 'undo' | 'redo'
type History = { undo: EditorSnapshot[]; redo: EditorSnapshot[] }

const empty: History = { undo: [], redo: [] }
const maxSnapshots = 50

export function useDraftHistory() {
  const [steps, setSteps] = useState(empty)
  const activeGroup = useRef<string | undefined>(undefined)

  function endGroup() {
    activeGroup.current = undefined
  }

  function clear() {
    endGroup()
    setSteps(empty)
  }

  function record(snapshot: EditorSnapshot, group?: string) {
    if (group !== undefined && group === activeGroup.current) return
    activeGroup.current = group
    setSteps((previous) => ({ undo: [...previous.undo, snapshot].slice(-maxSnapshots), redo: [] }))
  }

  function restore(direction: Direction, current: EditorSnapshot) {
    const snapshot = steps[direction].at(-1)
    if (!snapshot) return undefined
    endGroup()
    const reverse = direction === 'undo' ? 'redo' : 'undo'
    setSteps({ ...steps, [direction]: steps[direction].slice(0, -1), [reverse]: [...steps[reverse], current] })
    return snapshot
  }

  return { record, restore, endGroup, clear, canUndo: steps.undo.length > 0, canRedo: steps.redo.length > 0 }
}
