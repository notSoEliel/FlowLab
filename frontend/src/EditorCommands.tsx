import { useId, useState } from 'react'
import type { MouseEvent } from 'react'
import { ArrowUpRight, FlaskConical, Maximize2 } from 'lucide-react'
import type { StationDraft } from './simulation'
import { WorkspaceDialog } from './WorkspaceDialog'

function searchable(text: string) {
  return text.trim().normalize('NFD').replace(/\p{Mark}/gu, '').toLocaleLowerCase('es-PA')
}

export function EditorCommands({ stations, onClose, onSelect, onFit, onTry }: {
  stations: StationDraft[]
  onClose: () => void
  onSelect: (stationId: string) => void
  onFit: () => void
  onTry?: () => void
}) {
  const id = useId()
  const [query, setQuery] = useState('')
  const keywords = searchable(query)
  const stationHits = stations.map(({ id, name }, index) => ({ id, label: `${index + 1}. ${name.trim() || 'Sin nombre'}` }))
    .filter(({ label }) => searchable(label).includes(keywords))
  const commands = [
    { label: 'Encuadrar proceso', Icon: Maximize2, action: onFit },
    ...(onTry ? [{ label: 'Probar capacidad', Icon: FlaskConical, action: onTry }] : []),
  ].filter(({ label }) => searchable(label).includes(keywords))

  function activate(event: MouseEvent<HTMLButtonElement>, action: () => void) {
    event.currentTarget.closest('dialog')?.close()
    onClose()
    action()
  }

  return (
    <WorkspaceDialog title="Acciones del editor" className="editor-commands" onClose={onClose}>
      <div className="editor-commands__body">
        <div className="field">
          <label htmlFor={id}>Buscar acción o estación</label>
          <input id={id} data-initial-focus type="search" value={query} onChange={(event) => setQuery(event.currentTarget.value)} />
        </div>
        <p role="status" className="sr-only">{commands.length + stationHits.length} resultados.</p>
        {commands.length > 0 && <ul aria-label="Acciones del lienzo">
          {commands.map(({ label, Icon, action }) => <li key={label}>
            <button type="button" onClick={(event) => activate(event, action)}><Icon size={17} aria-hidden="true" />{label}</button>
          </li>)}
        </ul>}
        {stationHits.length > 0 && <ul aria-label="Estaciones encontradas">
          {stationHits.map(({ id, label }) => <li key={id}>
            <button type="button" onClick={(event) => activate(event, () => onSelect(id))}><ArrowUpRight size={17} aria-hidden="true" />{label}</button>
          </li>)}
        </ul>}
        {commands.length === 0 && stationHits.length === 0 && <p>No hay coincidencias. Prueba con otro nombre.</p>}
      </div>
    </WorkspaceDialog>
  )
}
