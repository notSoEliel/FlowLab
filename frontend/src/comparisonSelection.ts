import { projectPath } from './navigation'

export type ComparisonSelection = { baselineId: string; alternativeId: string }
export type ComparisonRole = 'baseline' | 'alternative'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function parseComparisonSelection(search: string) {
  const query = new URLSearchParams(search)
  function parse(key: string) {
    const values = query.getAll(key)
    const [value] = values
    if (values.length === 0) return { id: '', invalid: false }
    if (values.length !== 1 || !value || !uuid.test(value)) return { id: '', invalid: true }
    return { id: value.toLowerCase(), invalid: false }
  }
  const baseline = parse('base')
  const alternative = parse('alternativa')
  const repeated = Boolean(baseline.id && baseline.id === alternative.id)
  return {
    selection: { baselineId: baseline.id, alternativeId: repeated ? '' : alternative.id },
    invalid: baseline.invalid || alternative.invalid || repeated,
  }
}

export function setComparisonRun(selection: ComparisonSelection, role: ComparisonRole, id: string): ComparisonSelection {
  if (role === 'baseline') {
    return { baselineId: id, alternativeId: selection.alternativeId === id ? '' : selection.alternativeId }
  }
  return { baselineId: selection.baselineId === id ? '' : selection.baselineId, alternativeId: id }
}

export function comparisonPath(projectId: string, selection: ComparisonSelection) {
  const query = new URLSearchParams()
  if (selection.baselineId) query.set('base', selection.baselineId)
  if (selection.alternativeId) query.set('alternativa', selection.alternativeId)
  const route = projectPath('compare', projectId)
  return query.size ? `${route}?${query}` : route
}

export function decisionPath(projectId: string, decisionId: string) {
  const query = new URLSearchParams({ ficha: decisionId })
  return `${projectPath('compare', projectId)}?${query}`
}

export function decisionFromSearch(search: string) {
  const values = new URLSearchParams(search).getAll('ficha')
  if (values.length === 0) return undefined
  const [value] = values
  return values.length === 1 && value && uuid.test(value) ? value.toLowerCase() : null
}
