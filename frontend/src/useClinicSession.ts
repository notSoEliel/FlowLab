import { useEffect, useRef, useState } from 'react'
import { runClinicDemo } from './clinicDemo'
import type { ClinicCapacity, ClinicDemo } from './clinicDemo'

export type ClinicRecords = Partial<Record<ClinicCapacity, ClinicDemo>>

export function useClinicSession() {
  const [records, setRecords] = useState<ClinicRecords>({})
  const [pending, setPending] = useState<ClinicCapacity | null>(null)
  const [failed, setFailed] = useState<ClinicCapacity | null>(null)
  const request = useRef<AbortController | null>(null)

  useEffect(() => () => request.current?.abort(), [])

  function cancel() {
    request.current?.abort()
    request.current = null
    setPending(null)
    setFailed(null)
  }

  async function simulate(capacity: ClinicCapacity) {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setPending(capacity)
    setFailed(null)
    try {
      const result = await runClinicDemo(capacity, controller.signal)
      if (request.current === controller) setRecords((previous) => ({ ...previous, [capacity]: result }))
    } catch {
      if (request.current === controller) setFailed(capacity)
    } finally {
      if (request.current === controller) {
        request.current = null
        setPending(null)
      }
    }
  }

  function remember(results: ClinicRecords) {
    setRecords((previous) => ({ ...previous, ...results }))
  }

  return { records, pending, failed, cancel, simulate, remember }
}

export type ClinicSession = ReturnType<typeof useClinicSession>
