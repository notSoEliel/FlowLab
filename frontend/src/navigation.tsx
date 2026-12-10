import { useEffect, useRef, useState } from 'react'
import type { ComponentPropsWithRef } from 'react'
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

type LocationParts = Pick<URL, 'pathname' | 'search' | 'hash'>

function routeAddress({ pathname, search, hash }: LocationParts) {
  return pathname + search + hash
}

function focusLocation(hash: string, resetScroll: boolean) {
  const main = document.getElementById('contenido')
  const target = hash && document.getElementById(hash.slice(1))
  if (main && target && (target === main || main.contains(target))) {
    target.scrollIntoView({ block: 'start' })
    target.focus({ preventScroll: true })
  } else {
    if (resetScroll) window.scrollTo(0, 0)
    main?.focus({ preventScroll: true })
  }
}

export function useNavigation() {
  const [address, setAddress] = useState(() => routeAddress(window.location))
  const location = new URL(address, window.location.origin)
  const lastAddress = useRef(address)

  useEffect(() => {
    let focusFrame = 0
    const onHistory = () => {
      const nextAddress = routeAddress(window.location)
      if (nextAddress === lastAddress.current) return
      const previous = new URL(lastAddress.current, window.location.origin)
      const { pathname, hash } = window.location
      lastAddress.current = nextAddress
      setAddress(nextAddress)
      window.cancelAnimationFrame(focusFrame)
      if (pathname !== previous.pathname || hash !== previous.hash) {
        focusFrame = window.requestAnimationFrame(() => {
          if (routeAddress(window.location) !== nextAddress) return
          const target = hash && document.getElementById(hash.slice(1))
          // A native fragment link may have already focused the target and the user moved on inside it.
          if (pathname === previous.pathname && target && target.contains(document.activeElement)) return
          focusLocation(hash, false)
        })
      }
    }
    window.addEventListener('popstate', onHistory)
    window.addEventListener('hashchange', onHistory)
    return () => {
      window.removeEventListener('popstate', onHistory)
      window.removeEventListener('hashchange', onHistory)
      window.cancelAnimationFrame(focusFrame)
    }
  }, [])

  function navigate(destination: string, options: { replace?: boolean; preserveFocus?: boolean } = {}) {
    const next = new URL(destination, window.location.href)
    const nextAddress = routeAddress(next)
    if (nextAddress === routeAddress(window.location)) return
    const samePage = next.pathname === window.location.pathname
    if (options.replace) window.history.replaceState(null, '', nextAddress)
    else window.history.pushState(null, '', nextAddress)
    lastAddress.current = nextAddress
    const update = () => {
      flushSync(() => setAddress(nextAddress))
      focusLocation(next.hash, !samePage)
    }
    if (options.preserveFocus || samePage || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches ||
        document.querySelector('dialog[open]')) {
      // Scheduling also keeps route repairs made from an effect outside the React render cycle.
      if (options.preserveFocus) setAddress(nextAddress)
      else update()
      return
    }
    document.startViewTransition(() => {
      if (routeAddress(window.location) === nextAddress) update()
    }).ready.catch(() => {})
  }

  return { path: location.pathname, search: location.search, hash: location.hash, route: readRoute(location.pathname), navigate }
}

type LinkProps = Omit<ComponentPropsWithRef<'a'>, 'onClick' | 'href'> & {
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
