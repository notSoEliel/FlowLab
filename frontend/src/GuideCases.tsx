import { useEffect, useId, useRef, useState } from 'react'
import { ArrowUpRight, Play } from 'lucide-react'
import { clinicStation, logisticsStation, runClinicDemo, runLogisticsDemo } from './clinicDemo'
import type { ClinicDemo, ProcessExample } from './clinicDemo'
import { firstWaitingMinute } from './queueTimeline'
import { formatNumber } from './simulation'

const examples = [
  {
    key: 'clinic', title: 'Atención ambulatoria', description: '¿Cómo afecta una segunda ventanilla en Consulta?',
    context: 'Recepción → Consulta → Alta. Llegadas cada 6 min durante 120 min.',
    stationName: 'Consulta', stationId: clinicStation, copyName: 'Atención ambulatoria · copia de la demo',
    run: (signal: AbortSignal) => runClinicDemo(1, signal),
  },
  {
    key: 'logistics', title: 'Preparación de pedidos', description: '¿En qué momento empieza a acumularse trabajo frente a Empaque?',
    context: 'Recepción → Empaque → Despacho. Diez llegadas cada 3 min, con un horizonte de 30 min.',
    stationName: 'Empaque', stationId: logisticsStation, copyName: 'Preparación de pedidos · copia del ejemplo',
    run: runLogisticsDemo,
  },
]

type Example = typeof examples[number]

function GuideCase({ example, onCopy }: { example: Example; onCopy: (model: ProcessExample) => void }) {
  const id = useId()
  const [demo, setDemo] = useState<ClinicDemo | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const request = useRef<AbortController | null>(null)

  useEffect(() => () => request.current?.abort(), [])

  async function simulate() {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setFailed(false)
    try {
      const outcome = await example.run(controller.signal)
      if (!controller.signal.aborted) setDemo(outcome)
    } catch {
      if (!controller.signal.aborted) setFailed(true)
    } finally {
      if (request.current === controller) {
        request.current = null
        if (!controller.signal.aborted) setLoading(false)
      }
    }
  }

  const firstWait = demo ? firstWaitingMinute(demo.queue.points, demo.config.horizon_minutes) : null
  return (
    <article className="intervalo-guide-case" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{example.title}</h3>
      <p>{example.description}</p>
      <p className="intervalo-guide-case__context">{example.context}</p>
      <div className="intervalo-guide-case__actions">
        <button type="button" className="intervalo-action intervalo-action--outline" aria-disabled={loading || undefined}
          onClick={() => void simulate()}>
          <Play size={15} aria-hidden="true" />
          {loading ? 'Simulando…' : failed ? 'Reintentar simulación' : 'Simular este caso'}
        </button>
        {demo && <button type="button" className="intervalo-action" onClick={() => onCopy({
          config: demo.config, name: example.copyName, stationId: example.stationId,
        })}>Abrir una copia en el editor <ArrowUpRight size={16} aria-hidden="true" /></button>}
      </div>
      <p role="status" className="intervalo-guide-case__context">
        {loading ? 'Calculando los resultados con SimPy.' : demo ? 'Calculado por SimPy.' : ''}
      </p>
      {failed && <p role="alert" className="intervalo-demo-controls__error">No se pudo ejecutar el caso. Vuelve a intentarlo.</p>}
      {demo && (
        <>
          <dl className="intervalo-guide-case__readings">
            <div><dt>Completadas</dt><dd>{formatNumber(demo.result.summary.completed_mean)}</dd></div>
            <div><dt>Pendientes</dt><dd>{formatNumber(demo.result.summary.pending_mean)}</dd></div>
            <div><dt>Espera media</dt><dd>{formatNumber(demo.result.summary.mean_wait_minutes)} <span>min</span></dd></div>
          </dl>
          {firstWait !== null && <p>Primera espera en {example.stationName} al minuto {formatNumber(firstWait)}.</p>}
        </>
      )}
    </article>
  )
}

export function GuideCases({ onCopy }: { onCopy: (model: ProcessExample) => void }) {
  return (
    <section className="intervalo-guide" aria-labelledby="intervalo-guide-title">
      <h2 id="intervalo-guide-title">Ejemplos para probar</h2>
      <div className="intervalo-guide__grid">
        {examples.map((example) => <GuideCase key={example.key} example={example} onCopy={onCopy} />)}
      </div>
    </section>
  )
}
