import { describe, expect, it } from 'vitest'
import {
  buildQueueGraph, comparisonWaiting, firstWaitingMinute, queuePlotWidth, queueTimelineMinutes, waitingAtMinute,
} from './queueTimeline'

const firstMinute = 0.3333333333333333
const points = [
  { minute: 0, waiting: 0 },
  { minute: firstMinute, waiting: 1 },
  { minute: 0.7, waiting: 3 },
  { minute: 0.8, waiting: 0 },
  { minute: 1.2, waiting: 0 },
]

describe('reloj de colas', () => {
  it('conserva los minutos enteros del ejemplo de clínica como pasos del control', () => {
    const minutes = queueTimelineMinutes(120, [10])
    expect(minutes).toHaveLength(121)
    expect(minutes[10]).toBe(10)
    expect(minutes.at(-1)).toBe(120)
  })

  it('incluye el primer evento exacto, el corte y el horizonte fraccional en orden', () => {
    const first = firstWaitingMinute(points, 1.2)
    const minutes = queueTimelineMinutes(1.2, [first, 0.7777, first, null])
    expect(first).toBe(firstMinute)
    expect(minutes.filter((minute) => minute === first)).toHaveLength(1)
    expect(minutes).toContain(0.7777)
    expect(minutes).toEqual([...minutes].sort((left, right) => left - right))
    expect(minutes[0]).toBe(0)
    expect(minutes.at(-1)).toBe(1.2)
  })

  it('limita los pasos regulares sin perder los hitos en horizontes largos', () => {
    const minutes = queueTimelineMinutes(10080, [11.0035, 9972.25])
    expect(minutes.length).toBeLessThan(203)
    expect(minutes).toContain(11.0035)
    expect(minutes).toContain(9972.25)
    expect(minutes.at(-1)).toBe(10080)
    expect(queueTimelineMinutes(0.001, [])).toEqual([0, 0.001])
  })
})

describe('lectura de una traza escalonada', () => {
  it('solo lee los cambios en el instante exacto o más tarde', () => {
    expect(waitingAtMinute(points, 0.33)).toBe(0)
    expect(waitingAtMinute(points, firstMinute)).toBe(1)
    expect(waitingAtMinute(points, 0.699)).toBe(1)
    expect(waitingAtMinute(points, 0.7)).toBe(3)
    expect(waitingAtMinute(points, 0.8)).toBe(0)
  })

  it('excluye la instantánea de cierre del inicio de espera y permite una espera en cero', () => {
    expect(firstWaitingMinute([{ minute: 0, waiting: 0 }, { minute: 1.2, waiting: 2 }], 1.2)).toBeNull()
    expect(firstWaitingMinute([{ minute: 0, waiting: 1 }], 1.2)).toBe(0)
  })

  it('deja sin dato la serie corta desde el corte y no prolonga visualmente la curva', () => {
    const cutoff = 0.7
    const shortPoints = points.slice(0, 3)
    expect(comparisonWaiting(shortPoints, 0.699, cutoff)).toBe(1)
    expect(comparisonWaiting(shortPoints, cutoff, cutoff)).toBeNull()
    expect(comparisonWaiting(shortPoints, 1.2, cutoff)).toBeNull()
    expect(comparisonWaiting(points, 1.2, null)).toBe(0)

    const graph = buildQueueGraph(shortPoints, 1.2, 3)
    expect(graph.path).toMatch(/H 350\.000 V 2\.000$/)
    expect(graph.x(1.2)).toBe(queuePlotWidth)
  })
})
