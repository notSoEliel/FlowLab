import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { Printer } from 'lucide-react'
import { configurationChanges } from './configurationChanges'
import { formatNumber, formatRunDate } from './simulation'
import type { ComparisonMetricKey, ComparisonValues, RunChoice, RunComparisonResult } from './workspaceApi'

const metrics: Record<ComparisonMetricKey, [string, string]> = {
  throughput_per_hour: ['Rendimiento', 'ent./h'],
  admitted: ['Admitidas', 'ent./réplica'],
  completed: ['Completadas', 'ent./réplica'],
  pending: ['Pendientes', 'ent./réplica'],
  mean_wait_minutes: ['Espera media', 'min'],
  mean_time_in_system_minutes: ['Tiempo medio en sistema', 'min'],
}

const reasons: Record<NonNullable<RunComparisonResult['uncertainty']['reason']>, string> = {
  different_horizon: 'Los horizontes difieren. Los conteos corresponden a la duración de cada ejecución.',
  different_engine: 'Las versiones del motor difieren.',
  few_replications: 'Hay pocas réplicas para estimar un intervalo de confianza.',
  overlapping_seeds: 'Las semillas coinciden en parte.',
  zero_variability: 'La variabilidad observada no permite estimar un intervalo de confianza.',
}

const signed = new Intl.NumberFormat('es-PA', { signDisplay: 'exceptZero', maximumFractionDigits: 3 })
const percent = new Intl.NumberFormat('es-PA', { style: 'percent', maximumFractionDigits: 1 })

function Provenance({ role, run, seeds, deviation }: {
  role: string
  run: RunChoice
  seeds: number[]
  deviation: number | null
}) {
  return (
    <div className="comparison-provenance">
      <h5>{role}</h5>
      <strong>{run.scenario_name}</strong>
      <time dateTime={run.created_at}>{formatRunDate(run.created_at)}</time>
      <dl>
        <div><dt>Horizonte</dt><dd>{formatNumber(run.horizon_minutes)} min</dd></div>
        <div><dt>Réplicas</dt><dd>{formatNumber(run.replications)}</dd></div>
        <div><dt>Semilla inicial</dt><dd>{run.seed}</dd></div>
        <div><dt>Desv. estándar</dt><dd>{deviation === null ? 'Sin dato' : `${formatNumber(deviation)} ent./h`}</dd></div>
        <div><dt>Motor</dt><dd>{run.engine_version}</dd></div>
        <div><dt>Versión del escenario</dt><dd><code title={run.scenario_version_id}>{run.scenario_version_id.slice(0, 8)}</code></dd></div>
      </dl>
      <details className="comparison-seeds">
        <summary>Semillas de las réplicas</summary>
        <div>{seeds.join(', ') || 'Sin dato'}</div>
      </details>
    </div>
  )
}

function ThroughputChart({ result }: { result: RunComparisonResult }) {
  const throughput = result.metrics.find((metric) => metric.key === 'throughput_per_hour')
  const { uncertainty } = result
  const upper = Math.max(1, Math.ceil(Math.max(throughput?.baseline ?? 0, throughput?.alternative ?? 0)))
  const rows = [
    { label: 'Base', variant: 'base', value: throughput?.baseline ?? null },
    { label: 'Alternativa', variant: 'alternative', value: throughput?.alternative ?? null },
  ]
  const interval = uncertainty.confidence_level !== null && uncertainty.lower !== null && uncertainty.upper !== null
    ? `IC aproximado del ${percent.format(uncertainty.confidence_level)}: [${formatNumber(uncertainty.lower)}, ${formatNumber(uncertainty.upper)}] ent./h`
    : null
  const method = uncertainty.method === 'paired_t' ? 't pareada' : 't de Welch'

  return (
    <figure className="comparison-chart">
      <figcaption>Rendimiento por hora</figcaption>
      <p className="comparison-chart__delta">
        <strong>{throughput?.delta == null ? 'Sin dato' : `${signed.format(throughput.delta)} ent./h`}</strong>
        <span>Diferencia observada</span>
      </p>
      <div className="comparison-chart__axis" aria-hidden="true"><span>0</span><span>{formatNumber(upper)} ent./h</span></div>
      {rows.map(({ label, variant, value }) => (
        <div className="comparison-chart__row" key={variant}>
          <div><span>{label}</span><strong>{value === null ? 'Sin dato' : `${formatNumber(value)} ent./h`}</strong></div>
          <div className="comparison-chart__track" aria-hidden="true">
            <span className={`comparison-chart__bar comparison-chart__bar--${variant}`}
              style={{ inlineSize: `${(value ?? 0) / upper * 100}%` }} />
          </div>
        </div>
      ))}
      {(interval || uncertainty.reason) && (
        <div className="comparison-chart__notes">
          {interval && <p>{interval} ({method})</p>}
          {uncertainty.reason && <p>{reasons[uncertainty.reason]}</p>}
        </div>
      )}
    </figure>
  )
}

function MetricRow({ label, unit, values }: { label: string; unit: string; values: ComparisonValues }) {
  return (
    <tr>
      <th scope="row">{label}<small>{unit}</small></th>
      <td>{values.baseline === null ? <MissingValue /> : formatNumber(values.baseline)}</td>
      <td>{values.alternative === null ? <MissingValue /> : formatNumber(values.alternative)}</td>
      <td>{values.delta === null ? <MissingValue /> : signed.format(values.delta)}</td>
    </tr>
  )
}

function MissingValue() {
  return <><span aria-hidden="true">—</span><span className="sr-only">Sin dato</span></>
}

function MetricTable({ title, children }: { title: string; children: ReactNode }) {
  return (
    <table className="comparison-table">
      <caption className="sr-only">{title}</caption>
      <thead>
        <tr>
          <th scope="col">Indicador</th>
          <th scope="col">Base</th>
          <th scope="col">Alternativa</th>
          <th scope="col">Diferencia</th>
        </tr>
      </thead>
      {children}
    </table>
  )
}

function StationTable({ stations }: Pick<RunComparisonResult, 'stations'>) {
  return (
    <details className="comparison-stations">
      <summary>Indicadores por estación</summary>
      {stations.map((station) => {
        const name = station.baseline_name ?? station.alternative_name ?? station.id
        return (
          <div className="comparison-station" key={station.id}>
            <h4>{name}</h4>
            {station.baseline_name && station.alternative_name && station.baseline_name !== station.alternative_name
              && <p>Nombre en la alternativa: {station.alternative_name}</p>}
            <MetricTable title={`Indicadores de ${name}`}>
              <tbody>
                <MetricRow label="Cola media" unit="ent." values={station.mean_queue_length} />
                <MetricRow label="Cola máxima" unit="ent." values={station.max_queue_length} />
                <MetricRow label="Utilización" unit="% · Δ en pp" values={station.utilization_percent} />
              </tbody>
            </MetricTable>
          </div>
        )
      })}
    </details>
  )
}

function ConfigurationChanges({ baseline_config, alternative_config }: Pick<RunComparisonResult, 'baseline_config' | 'alternative_config'>) {
  const changes = configurationChanges(baseline_config, alternative_config)

  return (
    <section className="comparison-inputs">
      <h4>Qué cambió</h4>
      {changes.length ? (
        <table className="comparison-table comparison-table--changes">
          <caption className="sr-only">Configuración de las ejecuciones</caption>
          <thead>
            <tr>
              <th scope="col">Ajuste</th>
              <th scope="col">Base</th>
              <th scope="col">Alternativa</th>
            </tr>
          </thead>
          <tbody>
            {changes.map(({ key, label, baseline, alternative }) => (
              <tr key={key}>
                <th scope="row">{label}</th>
                <td>{baseline}</td>
                <td>{alternative}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="comparison-note">Las configuraciones guardadas coinciden. Puedes contrastar la procedencia y los resultados de ambas ejecuciones.</p>
      )}
      {changes.length > 1 && (
        <p className="comparison-note">Estas ejecuciones combinan varios ajustes. Para medir el efecto de un ajuste, compara dos configuraciones que solo difieran en ese ajuste.</p>
      )}
    </section>
  )
}

export function ComparisonReport({ result, projectName, children, decision }: {
  result: RunComparisonResult
  projectName: string
  children?: ReactNode
  decision?: ReactNode
}) {
  const headingId = useId()
  const report = useRef<HTMLElement>(null)

  useEffect(() => {
    let openedForPrint: HTMLDetailsElement[] = []
    function closePrintDetails() {
      for (const details of openedForPrint) details.open = false
      openedForPrint = []
    }
    function openPrintDetails() {
      const closed = report.current?.querySelectorAll<HTMLDetailsElement>('details:not([open])') ?? []
      for (const details of closed) {
        openedForPrint.push(details)
        details.open = true
      }
    }
    window.addEventListener('beforeprint', openPrintDetails)
    window.addEventListener('afterprint', closePrintDetails)
    return () => {
      window.removeEventListener('beforeprint', openPrintDetails)
      window.removeEventListener('afterprint', closePrintDetails)
      closePrintDetails()
    }
  }, [])

  return (
    <section className="comparison-report" ref={report} aria-labelledby={headingId}>
      <header className="comparison-report__header">
        <div>
          <h3 id={headingId}>Comparación de ejecuciones</h3>
          <p>{projectName}</p>
        </div>
        <button type="button" className="button button--secondary comparison-report__print" onClick={() => window.print()}>
          <Printer size={16} aria-hidden="true" /> Imprimir comparación
        </button>
      </header>
      {decision}
      <ConfigurationChanges baseline_config={result.baseline_config} alternative_config={result.alternative_config} />
      <section className="comparison-results">
        <div className="comparison-results__heading">
          <h4>Diferencias observadas</h4>
          {result.uncertainty.method === 'descriptive' && <span className="comparison-scope">Comparación descriptiva</span>}
        </div>
        <p className="comparison-caption">Diferencia = alternativa − base. Un guion indica que falta el dato.</p>
        <div className="comparison-outcomes">
          <ThroughputChart result={result} />
          <MetricTable title="Indicadores de las ejecuciones">
            <tbody>
              {result.metrics.map((metric) => {
                const [label, unit] = metrics[metric.key]
                return <MetricRow key={metric.key} label={label} unit={unit} values={metric} />
              })}
            </tbody>
          </MetricTable>
        </div>
      </section>
      {children}
      <section className="comparison-details">
        <h4>Ejecuciones guardadas</h4>
        <div className="comparison-sources">
          <Provenance role="Base" run={result.baseline} seeds={result.baseline_seeds} deviation={result.baseline_throughput_sd} />
          <Provenance role="Alternativa" run={result.alternative} seeds={result.alternative_seeds} deviation={result.alternative_throughput_sd} />
        </div>
      </section>
      {result.stations.length > 0 && <StationTable stations={result.stations} />}
    </section>
  )
}
