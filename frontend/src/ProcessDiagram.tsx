import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEvent, RefObject } from 'react'
import { ArrowDownToLine, ArrowUpRight, Box, GripVertical, Maximize, Minus, Plus } from 'lucide-react'
import { Background, BackgroundVariant, Handle, MarkerType, Panel, Position, ReactFlow, useReactFlow, useViewport } from '@xyflow/react'
import type { Edge, Node, NodeProps, NodeTypes } from '@xyflow/react'
import { stationCount } from './simulation'
import type { StationDraft } from './simulation'
import '@xyflow/react/dist/style.css'
import './process-diagram-reorder.css'

type StationNode = Node<{
  name: string
  index: number
  capacity: string
  duration: string
  isMean: boolean
  current: boolean
  reorderable: boolean
  moving: boolean
  select: () => void
}, 'station'>

type BoundaryNode = Node<{ direction: 'entry' | 'exit' }, 'boundary'>
type ProcessNode = StationNode | BoundaryNode

type StationSlot = { index: number; bounds: DOMRect }

type ReorderGesture = {
  id: string
  source: StationSlot
  pointerId: number
  startX: number
  moving: boolean
  slots: StationSlot[]
  surface: HTMLDivElement
  bounds: DOMRect
  stations: StationDraft[]
}

type ReorderPreview = {
  id: string
  index: number
  stations: StationDraft[]
  marker: { left: number; top: number; height: number } | null
}

function endGesture(reference: RefObject<ReorderGesture | null>) {
  const gesture = reference.current
  reference.current = null
  if (gesture?.surface.hasPointerCapture(gesture.pointerId)) {
    gesture.surface.releasePointerCapture(gesture.pointerId)
  }
  return gesture
}

function isInsideSurface(gesture: ReorderGesture, event: PointerEvent<HTMLDivElement>) {
  const { bounds } = gesture
  return event.clientX >= bounds.left && event.clientX <= bounds.right &&
    event.clientY >= bounds.top && event.clientY <= bounds.bottom
}

function destinationFor(gesture: ReorderGesture, clientX: number) {
  const distance = (slot: StationSlot) => Math.abs(clientX - (slot.bounds.left + slot.bounds.width / 2))
  return gesture.slots.reduce((nearest, slot) => distance(slot) < distance(nearest) ? slot : nearest, gesture.source)
}

function insertionMarker(gesture: ReorderGesture, destination: StationSlot) {
  if (destination.index === gesture.source.index) return null
  const before = destination.index < gesture.source.index
  const neighbor = gesture.slots.find((slot) => slot.index === destination.index + (before ? -1 : 1))
  const edge = before ? destination.bounds.left : destination.bounds.right
  const gapEdge = before ? neighbor?.bounds.right : neighbor?.bounds.left
  const x = gapEdge === undefined
    ? edge + destination.bounds.width * (before ? -0.1 : 0.1)
    : (edge + gapEdge) / 2
  return {
    left: Math.max(4, Math.min(gesture.bounds.width - 4, x - gesture.bounds.left)),
    top: destination.bounds.top - gesture.bounds.top,
    height: destination.bounds.height,
  }
}

function Station({ id, data }: NodeProps<StationNode>) {
  const { getNode, getZoom, setCenter } = useReactFlow()

  return (
    <div className="diagram-station" data-station-id={id} data-station-index={data.index - 1}
      data-station-moving={data.moving || undefined}>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <span className="diagram-station__index"><Box size={14} aria-hidden="true" />{String(data.index).padStart(2, '0')}</span>
      {data.reorderable && (
        <span className="diagram-station__grip nodrag nopan" data-reorder-handle=""
          title="Arrastrar para reordenar" aria-hidden="true">
          <GripVertical size={18} />
        </span>
      )}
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

function ViewportControls({ fitButtonRef }: { fitButtonRef?: RefObject<HTMLButtonElement | null> }) {
  const { zoomIn, zoomOut, fitView } = useReactFlow()
  const { zoom } = useViewport()
  return (
    <Panel position="bottom-right" className="diagram-controls">
      <button type="button" aria-label="Alejar diagrama" title="Alejar" onClick={() => void zoomOut()}><Minus size={16} /></button>
      <span aria-hidden="true">{Math.round(zoom * 100)}%</span>
      <button type="button" aria-label="Acercar diagrama" title="Acercar" onClick={() => void zoomIn()}><Plus size={16} /></button>
      <button ref={fitButtonRef} type="button" aria-label="Ajustar diagrama a la ventana" title="Ajustar diagrama" onClick={() => void fitView({ padding: 0.15 })}><Maximize size={15} /></button>
    </Panel>
  )
}

export default function ProcessDiagram({
  stations,
  selectedId,
  onSelect,
  onAdd,
  onReorder,
  atCapacity,
  fitButtonRef,
}: {
  stations: StationDraft[]
  selectedId: string
  onSelect: (id: string) => void
  onAdd?: () => void
  onReorder?: (stationId: string, targetIndex: number) => void
  atCapacity: boolean
  fitButtonRef?: RefObject<HTMLButtonElement | null>
}) {
  const gestureRef = useRef<ReorderGesture | null>(null)
  const [preview, setPreview] = useState<ReorderPreview | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const canReorder = Boolean(onReorder && stations.length > 1)
  const visiblePreview = canReorder && preview?.stations === stations ? preview : null

  const cancelReorder = useCallback(() => {
    if (!endGesture(gestureRef)?.moving) return
    setPreview(null)
    setAnnouncement('Movimiento cancelado.')
  }, [])

  useEffect(() => {
    if (!canReorder) return
    function cancelOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || !gestureRef.current) return
      event.preventDefault()
      event.stopPropagation()
      cancelReorder()
    }
    window.addEventListener('keydown', cancelOnEscape, true)
    window.addEventListener('blur', cancelReorder)
    window.addEventListener('resize', cancelReorder)
    window.addEventListener('scroll', cancelReorder, true)
    return () => {
      window.removeEventListener('keydown', cancelOnEscape, true)
      window.removeEventListener('blur', cancelReorder)
      window.removeEventListener('resize', cancelReorder)
      window.removeEventListener('scroll', cancelReorder, true)
      endGesture(gestureRef)
    }
  }, [canReorder, cancelReorder, stations])

  function startReorder(event: PointerEvent<HTMLDivElement>) {
    if (!canReorder || gestureRef.current || !event.isPrimary || event.button !== 0 || event.pointerType === 'touch') return
    const origin = event.target instanceof Element ? event.target : null
    const grip = origin?.closest('[data-reorder-handle]')
    const station = grip?.closest<HTMLElement>('[data-station-id]')
    if (!station?.dataset.stationId) return
    const surface = event.currentTarget
    const slots = Array.from(surface.querySelectorAll<HTMLElement>('[data-station-index]'), (node) => ({
      index: Number(node.dataset.stationIndex),
      bounds: node.getBoundingClientRect(),
    }))
    const source = slots.find((slot) => slot.index === Number(station.dataset.stationIndex))
    if (!source) return
    event.preventDefault()
    surface.setPointerCapture(event.pointerId)
    setAnnouncement('')
    gestureRef.current = {
      id: station.dataset.stationId, source, pointerId: event.pointerId, startX: event.clientX,
      moving: false, slots, surface, bounds: surface.getBoundingClientRect(), stations,
    }
  }

  function cancelPointer(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerId === gestureRef.current?.pointerId) cancelReorder()
  }

  function moveReorder(event: PointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    if (gesture.stations !== stations || !isInsideSurface(gesture, event)) {
      cancelReorder()
      return
    }
    if (!gesture.moving && Math.abs(event.clientX - gesture.startX) < 6) return
    gesture.moving = true
    const destination = destinationFor(gesture, event.clientX)
    setPreview((current) => current?.id === gesture.id && current.index === destination.index && current.stations === stations
      ? current
      : { id: gesture.id, index: destination.index, stations, marker: insertionMarker(gesture, destination) })
  }

  function finishReorder(event: PointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    if (gesture.stations !== stations || !isInsideSurface(gesture, event)) {
      cancelReorder()
      return
    }
    endGesture(gestureRef)
    setPreview(null)
    if (!gesture.moving) return
    const { index } = destinationFor(gesture, event.clientX)
    if (index !== gesture.source.index) onReorder?.(gesture.id, index)
  }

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
        reorderable: canReorder,
        moving: visiblePreview?.id === station.id,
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
        {onAdd && <button type="button" className="button button--canvas" onClick={onAdd} disabled={atCapacity}>
          <Plus size={17} aria-hidden="true" /> Agregar estación
        </button>}
      </header>
      <div className="diagram__surface" data-reordering={visiblePreview ? true : undefined}
        onPointerDown={startReorder} onPointerMove={moveReorder} onPointerUp={finishReorder}
        onPointerCancel={cancelPointer} onLostPointerCapture={cancelPointer}
      >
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
          onMoveStart={cancelReorder}
          aria-label="Diagrama de estaciones en serie"
        >
          <Background variant={BackgroundVariant.Dots} gap={22} color="#aba1c1" size={1} />
          <ViewportControls fitButtonRef={fitButtonRef} />
        </ReactFlow>
        {visiblePreview?.marker && (
          <>
            <div className="diagram__drop-rule" style={visiblePreview.marker} data-drop-target={visiblePreview.index} aria-hidden="true" />
            <p className="diagram__drop-position">Posición {visiblePreview.index + 1} de {stations.length}</p>
          </>
        )}
        <p className="sr-only" role="status">{announcement}</p>
        <div className="diagram__legend" aria-hidden="true">
          <Box size={14} /> Estación <span className="diagram__legend-line" /> Sentido del flujo
        </div>
      </div>
    </section>
  )
}
