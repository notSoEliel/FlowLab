import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Play } from 'lucide-react'
import { MotionHero } from './MotionHero'
import { IndustryScene } from './IndustryScene'
import ProcessDiagram from './ProcessDiagram'
import { RouteLink } from './navigation'
import { fromSimulationRequest, matchesSavedModel } from './simulation'
import type { SimulationRequest } from './simulation'
import type { ClinicSession } from './useClinicSession'
import { presentationPath, runClinicDemo } from './clinicDemo'
import recording from './clinicDraft.json'
import './showcase.css'

const model = fromSimulationRequest('Clínica', recording.response.config as SimulationRequest)
const stages = ['Portada', 'Propuesta', 'Editor']

export default function Showcase({stage, navigate, clinic}: {
  stage: '1' | '2' | '3'
  navigate: (path: string) => void
  clinic: ClinicSession
}) {
  const [capacity, setCapacity] = useState<1 | 2>(1)
  const [selected, select] = useState('consulta')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  const active = model.stations.find(station => station.id === selected)!
  const alternative = {...model, stations: model.stations.map(station =>
    station.id === 'consulta' ? {...station, capacity: String(capacity)} : station)}

  useEffect(() => {
    const exit = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) navigate('/')
    }
    window.addEventListener('keydown', exit)
    return () => window.removeEventListener('keydown', exit)
  }, [navigate])

  useEffect(() => {
    window.scrollTo(0, 0)
    // Replay the opening motion when the presenter returns from PowerPoint.
    function replay() {
      if (stage !== '1' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
      document.querySelector('.showcase .motion-art')?.getAnimations({subtree:true}).forEach(animation => {
        animation.currentTime = 0
        animation.play()
      })
    }
    window.addEventListener('focus', replay)
    const controller = new AbortController()
    request.current = controller
    return () => {
      window.removeEventListener('focus', replay)
      controller.abort()
    }
  }, [stage])

  async function simulate() {
    const signal = request.current?.signal
    if (!signal || capacity !== 2 || pending) return
    setPending(true)
    setError('')
    try {
      const [base, changed] = await Promise.all([runClinicDemo(1, signal), runClinicDemo(capacity, signal)])
      if (signal.aborted) return
      if (!matchesSavedModel(model, model.name, base.config) ||
          !matchesSavedModel(alternative, alternative.name, changed.config)) {
        setError('El caso de la API difiere del borrador. Revisa las versiones antes de comparar.')
        return
      }
      clinic.remember({1: base, 2: changed})
      navigate(presentationPath('cola'))
    } catch {
      if (!signal.aborted) setError('No se pudo simular. Comprueba la conexión local y pulsa de nuevo «Simular y comparar».')
    } finally {
      setPending(false)
    }
  }

  return <div className="showcase" data-stage={stage}>
    <header className="showcase-bar">
      <span className="wordmark"><span className="intervalo-mark" aria-hidden="true" />FlowLab</span>
      <nav aria-label="Preparar la simulación">{stages.map((label,i)=>
        <RouteLink key={label} navigate={navigate} href={'/?sustentar='+(i+1)} aria-current={Number(stage)===i+1?'step':undefined}>{label}</RouteLink>)}
      </nav>
      <RouteLink navigate={navigate} href="/">Salir</RouteLink>
    </header>
    {stage==='1' && <MotionHero navigate={navigate} showcase />}
    {stage==='2' && <section className="showcase-ai">
      <div>
        <p className="showcase-source">Qwen3 de 4B · Propuesta guardada</p>
        <h1>Del texto al modelo</h1>
        <blockquote>{recording.request.description}</blockquote>
        <small>Generado previamente con Ollama local y MCP. El límite de 40 es un tope. En dos horas llegan 20 pacientes.</small>
      </div>
      <div className="showcase-plan">
        <IndustryScene sector={4} capacity={1} />
        <ol>{model.stations.map(station=><li key={station.id}><strong>{station.name}</strong>{station.service.time} min<br/>{station.capacity} {station.capacity==='1'?'puesto':'puestos'}</li>)}</ol>
        <RouteLink className="showcase-go" navigate={navigate} href="/?sustentar=3">Revisar en el editor <ArrowRight aria-hidden="true" /></RouteLink>
      </div>
    </section>}
    {stage==='3' && <section className="showcase-edit">
      <h1>¿Y si abrimos otro consultorio?</h1>
      <p>Una llegada cada {model.arrivals.interval.time} min durante {model.horizon} min. Solo cambia la capacidad de Consulta.</p>
      <ProcessDiagram stations={alternative.stations} selectedId={selected} onSelect={select} atCapacity />
      <div className="showcase-controls">
        <p><strong>{active.name}</strong> · {active.service.time} min por paciente</p>
        <fieldset disabled={pending}><legend>Consultorios</legend>{([1,2] as const).map(n=>
          <button type="button" key={n} aria-label={n===1?'1 consultorio':'2 consultorios'} aria-pressed={n===capacity}
            onClick={()=>{select('consulta');setCapacity(n);setError('')}}>{n}</button>)}</fieldset>
        <button className="showcase-go" type="button" disabled={capacity===1||pending} onClick={simulate}>
          <Play size={18} aria-hidden="true"/>{pending?'Simulando…':'Simular y comparar'}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </section>}
  </div>
}
