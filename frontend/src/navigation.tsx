import { useEffect, useState } from 'react'
import type { AnchorHTMLAttributes } from 'react'
import { flushSync } from 'react-dom'

export type ProjectView = 'model' | 'history' | 'compare'
type Page = 'home' | 'demo' | 'about' | 'projects' | 'results' | 'run' | 'missing' | ProjectView
type Route = {
  page: Page
  projectId?: string
  scenarioId?: string
  runId?: string
}

const idPattern = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const projectPages = { model: 'modelo', history: 'ejecuciones', compare: 'comparar' } as const
const pageBySegment = { modelo: 'model', ejecuciones: 'history', comparar: 'compare' } as const
const plainPages: Record<string, Page> = {
  '/': 'home', '/demo': 'demo', '/como-funciona': 'about', '/modelo': 'model',
  '/proyectos': 'projects', '/ejecuciones': 'history', '/comparar': 'compare', '/resultados': 'results',
}

export function readRoute(path: string): Route {
  const normalized = path.replace(/\/+$/, '') || '/'
  const page = Object.hasOwn(plainPages, normalized) ? plainPages[normalized] : undefined
  if (page) return { page }
  const run = normalized.match(new RegExp(`^/proyectos/(${idPattern})/escenarios/(${idPattern})/ejecuciones/(${idPattern})$`))
  if (run) return { page: 'run', projectId: run[1], scenarioId: run[2], runId: run[3] }
  const model = normalized.match(new RegExp(`^/proyectos/(${idPattern})/escenarios/(${idPattern})/modelo$`))
  if (model) return { page: 'model', projectId: model[1], scenarioId: model[2] }
  const project = normalized.match(new RegExp(`^/proyectos/(${idPattern})(?:/(modelo|ejecuciones|comparar))?$`))
  if (!project) return { page: 'missing' }
  const segment = (project[2] || 'modelo') as keyof typeof pageBySegment
  return { page: pageBySegment[segment], projectId: project[1] }
}

export function projectPath(page: ProjectView, projectId?: string, scenarioId?: string) {
  if (page === 'model' && projectId && scenarioId) return `/proyectos/${projectId}/escenarios/${scenarioId}/modelo`
  return projectId ? `/proyectos/${projectId}/${projectPages[page]}` : `/${projectPages[page]}`
}

export function runPath(projectId: string, scenarioId: string, runId: string) {
  return `/proyectos/${projectId}/escenarios/${scenarioId}/ejecuciones/${runId}`
}

export function useNavigation() {
  const [path, setPath] = useState(() => window.location.pathname)

  useEffect(() => {
    const onHistory = () => setPath(window.location.pathname)
    window.addEventListener('popstate', onHistory)
    return () => window.removeEventListener('popstate', onHistory)
  }, [])

  function navigate(destination: string, options: { replace?: boolean; preserveFocus?: boolean } = {}) {
    if (destination === window.location.pathname) return
    if (options.replace) window.history.replaceState(null, '', destination)
    else window.history.pushState(null, '', destination)
    const update = () => {
      flushSync(() => setPath(destination))
      if (!options.preserveFocus) {
        window.scrollTo(0, 0)
        document.getElementById('contenido')?.focus({ preventScroll: true })
      }
    }
    if (options.preserveFocus || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches ||
        document.querySelector('dialog[open]')) {
      // Scheduling also keeps route repairs made from an effect outside the React render cycle.
      if (options.preserveFocus) setPath(destination)
      else update()
      return
    }
    document.startViewTransition(() => {
      if (window.location.pathname === destination) update()
    }).ready.catch(() => {})
  }

  return { path, route: readRoute(path), navigate }
}

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'onClick' | 'href'> & {
  href: string
  navigate: (path: string) => void
}

export function RouteLink({ href, navigate, ...props }: LinkProps) {
  return (
    <a {...props} href={href} onClick={(event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
          (props.target && props.target !== '_self')) return
      event.preventDefault()
      navigate(href)
    }} />
  )
}
