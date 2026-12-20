import { useCallback, useEffect, useRef, useState } from 'react'
import { checkHealth } from '../services/healthService'

export default function useBackendHealth() {
  const [health, setHealth] = useState({ state: 'checking' })
  const active = useRef(null)

  const refresh = useCallback(async () => {
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    setHealth({ state: 'checking' })
    try {
      const result = await checkHealth(controller.signal)
      if (!controller.signal.aborted) setHealth({ ...result, checkedAt: new Date() })
    } catch {
      if (!controller.signal.aborted) setHealth({ state: 'offline', checkedAt: new Date() })
    }
  }, [])

  useEffect(() => {
    // Skip the initial StrictMode probe, and check just once for the entire layout.
    let mounted = true
    queueMicrotask(() => { if (mounted) refresh() })
    return () => {
      mounted = false
      active.current?.abort()
    }
  }, [refresh])

  return { ...health, refresh }
}
