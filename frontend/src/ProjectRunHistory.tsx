import { History } from 'lucide-react'
import type { ComparisonRole } from './comparisonSelection'
import { formatNumber, formatRunDate } from './simulation'
import type { SavedRun } from './workspaceApi'
import './project-run-history.css'

export type HistorySelection = Record<ComparisonRole, SavedRun | null>

function selectedRun(entry: SavedRun | null) {
  return entry ? <>{entry.scenario_name}<time dateTime={entry.created_at}>{formatRunDate(entry.created_at)} · {entry.id.slice(0, 8)}</time></>
    : 'Elige una ejecución'
}

export function ProjectRunHistory({ runs, selection, scenarioSelected, disabled, openRun, pick, compare }: {
  runs: SavedRun[]
  selection: HistorySelection
  scenarioSelected: boolean
  disabled: boolean
  openRun: (id: string) => void
  pick: (entry: SavedRun, role: ComparisonRole) => void
  compare: () => void
}) {
  return (
    <section className="run-history" aria-labelledby="history-title">
      <h3 id="history-title"><History size={18} aria-hidden="true" /> Historial de simulaciones</h3>
      <div className="run-history__comparison" role="group" aria-label="Selección para comparar">
        <dl>
          <div><dt>Base</dt><dd>{selectedRun(selection.baseline)}</dd></div>
          <div><dt>Alternativa</dt><dd>{selectedRun(selection.alternative)}</dd></div>
        </dl>
        <button type="button" className="button button--secondary" onClick={compare}
          disabled={disabled || !selection.baseline || !selection.alternative}>Abrir la comparación</button>
      </div>
      {runs.length ? (
        <ol className="run-history__list">
          {runs.map((entry) => {
            const date = formatRunDate(entry.created_at)
            const label = `${entry.scenario_name}, ${date}, ${entry.id.slice(0, 8)}`
            return (
              <li className="history-entry" key={entry.id}>
                <div>
                  <strong>{entry.scenario_name}</strong>
                  <time dateTime={entry.created_at}>{date}</time>
                  <span>{formatNumber(entry.horizon_minutes)} min · {entry.replications} {entry.replications === 1 ? 'réplica' : 'réplicas'} · {formatNumber(entry.summary.throughput_mean_per_hour)} ent./h</span>
                  <span>Semilla {entry.seed}</span>
                </div>
                <div className="history-entry__actions">
                  <button type="button" className="button button--text" disabled={disabled} onClick={() => openRun(entry.id)}>Ver resultado</button>
                  <button type="button" className="button button--secondary" aria-label={`Base, ${label}`}
                    aria-pressed={selection.baseline?.id === entry.id} disabled={disabled} onClick={() => pick(entry, 'baseline')}>Base</button>
                  <button type="button" className="button button--secondary" aria-label={`Alternativa, ${label}`}
                    aria-pressed={selection.alternative?.id === entry.id} disabled={disabled} onClick={() => pick(entry, 'alternative')}>Alternativa</button>
                </div>
              </li>
            )
          })}
        </ol>
      ) : <p>{scenarioSelected ? 'Las ejecuciones guardadas de este escenario aparecerán aquí.' : 'Elige un escenario para consultar sus ejecuciones.'}</p>}
    </section>
  )
}
