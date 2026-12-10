import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import type { QueuePoint } from './clinicDemo'

const playbackTickMs = 75
const timelineSteps = [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 5, 10, 30, 60]

export const exactMinute = new Intl.NumberFormat('es-PA', { maximumFractionDigits: 20 })
export const queuePlotWidth = 600
export const queuePlotHeight = 180
export const queueGridPath = `M 0 2 H ${queuePlotWidth} M 0 ${queuePlotHeight / 2} H ${queuePlotWidth} M 0 ${queuePlotHeight - 2} H ${queuePlotWidth} M ${queuePlotWidth / 4} 0 V ${queuePlotHeight} M ${queuePlotWidth / 2} 0 V ${queuePlotHeight} M ${queuePlotWidth * 3 / 4} 0 V ${queuePlotHeight}`

export function waitingAtMinute(points: readonly QueuePoint[], minute: number) {
  let left = 0
  let right = points.length
  while (left < right) {
    const middle = Math.floor((left + right) / 2)
    const point = points[middle]
    if (point && point.minute <= minute) left = middle + 1
    else right = middle
  }
  return points[left - 1]?.waiting ?? 0
}

export function comparisonWaiting(points: readonly QueuePoint[], minute: number, cutoff: number | null) {
  return cutoff !== null && minute >= cutoff ? null : waitingAtMinute(points, minute)
}

export function firstWaitingMinute(points: readonly QueuePoint[], horizon: number) {
  return points.find(({ minute, waiting }) => minute < horizon && waiting > 0)?.minute ?? null
}

export function firstQueuePeak(points: readonly QueuePoint[], horizon: number) {
  let peak: QueuePoint | null = null
  for (const point of points) {
    if (point.minute < horizon && point.waiting > (peak?.waiting ?? 0)) {
      peak = point
    }
  }
  return peak
}

export function validQueuePoints(points: unknown, horizon: number): points is readonly QueuePoint[] {
  if (!Array.isArray(points) || points.length < 2 || points[0]?.minute !== 0 ||
    points.at(-1)?.minute !== horizon || points.at(-1)?.waiting !== points.at(-2)?.waiting) return false
  return points.every((point, index) => (
    Number.isFinite(point?.minute) && Number.isSafeInteger(point?.waiting) && point.waiting >= 0 &&
    (index === 0 || point.minute > points[index - 1]?.minute)
  ))
}

export function queueTimelineMinutes(horizon: number, landmarks: readonly (number | null)[]) {
  const tickMinutes = timelineSteps.find((size) => horizon / size <= 200) ?? 60
  const regularCount = Math.ceil(horizon / tickMinutes)
  const minutes = new Set([0, horizon])
  for (let tick = 1; tick < regularCount; tick += 1) {
    minutes.add(Math.min(horizon, Number((tick * tickMinutes).toFixed(3))))
  }
  for (const landmark of landmarks) {
    if (landmark !== null && landmark >= 0 && landmark <= horizon) minutes.add(landmark)
  }
  return [...minutes].sort((left, right) => left - right)
}

export function useQueueTimeline(
  horizon: number,
  landmarks: readonly (number | null)[],
  onMinuteChange?: (minute: number) => void,
  startAt = 0,
) {
  const minutes = useMemo(() => queueTimelineMinutes(horizon, landmarks), [horizon, landmarks])
  const [cursor, setCursor] = useState(() => ({ tick: Math.max(0, minutes.indexOf(startAt)), playing: false }))
  const { playing } = cursor
  const timelineMax = minutes.length - 1
  const tick = Math.min(cursor.tick, timelineMax)
  const minute = minutes[tick] ?? horizon
  const reportMinute = useEffectEvent((value: number) => onMinuteChange?.(value))

  useEffect(() => { reportMinute(minute) }, [minute])

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      setCursor((previous) => {
        if (!previous.playing) return previous
        const nextTick = Math.min(timelineMax, previous.tick + 1)
        return { tick: nextTick, playing: nextTick < timelineMax }
      })
    }, playbackTickMs)
    return () => window.clearInterval(timer)
  }, [timelineMax, playing])

  function togglePlayback() {
    setCursor((previous) => ({
      tick: !previous.playing && previous.tick >= timelineMax ? 0 : previous.tick,
      playing: !previous.playing,
    }))
  }

  function selectTick(nextTick: number) {
    setCursor({ tick: Math.max(0, Math.min(nextTick, timelineMax)), playing: false })
  }

  function seekMinute(nextMinute: number) {
    const index = minutes.indexOf(nextMinute)
    if (index >= 0) selectTick(index)
  }

  return { minute, tick, timelineMax, playing, togglePlayback, selectTick, seekMinute }
}

export function buildQueueGraph(points: readonly QueuePoint[], horizon: number, maximum: number) {
  const x = (minute: number) => queuePlotWidth * minute / horizon
  const y = (waiting: number) => queuePlotHeight - 2 - (queuePlotHeight - 4) * waiting / maximum
  const path = points.map(({ minute, waiting }, index) =>
    index === 0
      ? `M ${x(minute).toFixed(3)} ${y(waiting).toFixed(3)}`
      : `H ${x(minute).toFixed(3)} V ${y(waiting).toFixed(3)}`,
  ).join(' ')
  return { x, y, path }
}
