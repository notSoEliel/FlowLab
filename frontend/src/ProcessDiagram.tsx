import { ArrowDownToLine, ArrowUpRight, Box, Maximize, Minus, Plus } from 'lucide-react'
import { Background, BackgroundVariant, Handle, MarkerType, Panel, Position, ReactFlow, useReactFlow, useViewport } from '@xyflow/react'
import type { Edge, Node, NodeProps, NodeTypes } from '@xyflow/react'
import { stationCount } from './simulation'
import type { StationDraft } from './simulation'
import '@xyflow/react/dist/style.css'

type StationNode = Node<{
  name: string
  index: number
  capacity: string
  duration: string
  isMean: boolean
  current: boolean
  select: () => void
}, 'station'>

type BoundaryNode = Node<{ direction: 'entry' | 'exit' }, 'boundary'>
type ProcessNode = StationNode | BoundaryNode

function Station({ id, data }: NodeProps<StationNode>) {
  const { getNode, getZoom, setCenter } = useReactFlow()

  return (
    <div className="diagram-station">
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <span className="diagram-station__index"><Box size={14} aria-hidden="true" />{String(data.index).padStart(2, '0')}</span>
      <button
        className="diagram-station__button nodrag nopan"
        type="button"
        aria-pressed={data.current}
        aria-label={`${data.name}, editar estación`}
        onClick={data.select}
        onFocus={(event) => {
          if (!event.target.matches(':focus-visible')) return
          const surface = event.target.closest('.diagram__surface')
          const card = event.target.closest('.diagram-station')
          if (!surface || !card) return
          const view = surface.getBoundingClientRect()
          const bounds = card.getBoundingClientRect()
          if (bounds.left >= view.left && bounds.right <= view.right) return
          const node = getNode(id)
          if (node) void setCenter(node.position.x + 88.5, node.position.y + 59, { zoom: getZoom() })
        }}
      >
        {data.name}
      </button>
      <span className="diagram-station__details">
        {data.capacity || '—'} rec. <span aria-hidden="true">/</span> {data.duration || '—'} min{data.isMean ? ' medio' : ''}
      </span>
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  )
}

function Boundary({ data }: NodeProps<BoundaryNode>) {
  const entry = data.direction === 'entry'
  return (
    <div className="diagram-boundary">
      <Handle type={entry ? 'source' : 'target'} position={entry ? Position.Right : Position.Left} isConnectable={false} />
      <span className="diagram-boundary__mark">
        {entry ? <ArrowDownToLine size={19} /> : <ArrowUpRight size={20} />}
      </span>
      <span className="diagram-boundary__label">{entry ? 'Entrada' : 'Salida'}</span>
    </div>
  )
}

const nodeTypes = { station: Station, boundary: Boundary } satisfies NodeTypes
const defaultEdgeOptions = {
  type: 'straight',
  selectable: false,
  focusable: false,
  markerEnd: { type: MarkerType.ArrowClosed, color: '#5b69a0', width: 18, height: 18 },
}

function ViewportControls() {
  const { zoomIn, zoomOut, fitView } = useReactFlow()
  const { zoom } = useViewport()
  return (
    <Panel position="bottom-right" className="diagram-controls">
      <button type="button" aria-label="Alejar diagrama" title="Alejar" onClick={() => void zoomOut()}><Minus size={16} /></button>
      <span aria-hidden="true">{Math.round(zoom * 100)}%</span>
      <button type="button" aria-label="Acercar diagrama" title="Acercar" onClick={() => void zoomIn()}><Plus size={16} /></button>
      <button type="button" aria-label="Ajustar diagrama a la ventana" title="Ajustar diagrama" onClick={() => void fitView({ padding: 0.15 })}><Maximize size={15} /></button>
    </Panel>
  )
}

export default function ProcessDiagram({
  stations,
  selectedId,
  onSelect,
  onAdd,
  atCapacity,
}: {
  stations: StationDraft[]
  selectedId: string
  onSelect: (id: string) => void
  onAdd: () => void
  atCapacity: boolean
}) {
  const nodes: ProcessNode[] = [
    { id: 'entry', type: 'boundary', position: { x: 0, y: 41 }, data: { direction: 'entry' } },
    ...stations.map((station, index): StationNode => ({
      id: station.id,
      type: 'station',
      style: { pointerEvents: 'all' },
      position: { x: 106 + index * 215, y: 0 },
      data: {
        name: station.name.trim() || `Estación ${index + 1}`,
        index: index + 1,
        capacity: station.capacity,
        duration: station.service.time,
        isMean: station.service.kind === 'exponential',
        current: station.id === selectedId,
        select: () => onSelect(station.id),
      },
    })),
    {
      id: 'exit',
      type: 'boundary',
      position: { x: 90 + stations.length * 215, y: 41 },
      data: { direction: 'exit' },
    },
  ]

  const edges: Edge[] = nodes.slice(1).map((node, index) => ({
    id: `link-${node.id}`,
    source: nodes[index]?.id ?? 'entry',
    target: node.id,
  }))

  return (
    <section className="diagram frame" aria-labelledby="diagram-title">
      <header className="diagram__header">
        <div>
          <h2 id="diagram-title">Diagrama de proceso</h2>
          <p>{stationCount(stations.length)} en serie</p>
        </div>
        <button type="button" className="button button--canvas" onClick={onAdd} disabled={atCapacity}>
          <Plus size={17} aria-hidden="true" /> Agregar estación
        </button>
      </header>
      <div className="diagram__surface">
        <ReactFlow<ProcessNode, Edge>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          defaultEdgeOptions={defaultEdgeOptions}
          fitView
          fitViewOptions={{ padding: 0.14, maxZoom: 1.08 }}
          minZoom={0.18}
          maxZoom={2}
          nodesDraggable={false}
          nodesConnectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          elementsSelectable={false}
          panOnDrag
          zoomOnScroll={false}
          zoomOnDoubleClick={false}
          preventScrolling={false}
          proOptions={{ hideAttribution: true }}
          disableKeyboardA11y
          aria-label="Diagrama de estaciones en serie"
        >
          <Background variant={BackgroundVariant.Dots} gap={22} color="#aba1c1" size={1} />
          <ViewportControls />
        </ReactFlow>
        <div className="diagram__legend" aria-hidden="true">
          <Box size={14} /> Estación <span className="diagram__legend-line" /> Sentido del flujo
        </div>
      </div>
    </section>
  )
}
