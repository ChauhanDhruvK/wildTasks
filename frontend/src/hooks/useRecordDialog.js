import { useEffect, useRef, useState } from 'react'

const uncertainCodes = new Set(['TIMEOUT', 'AMBIGUOUS_WRITE_RESULT', 'NETWORK_ERROR', 'INVALID_RESPONSE'])

// A dialog is keyed by mode, so opening Edit from View always performs a fresh read.
export default function useRecordDialog({ mode, id, load, onComplete }) {
  const [latest, setLatest] = useState(null)
  const [readError, setReadError] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState(null)
  const pending = useRef(null)
  const needsRead = mode === 'view' || mode === 'edit'

  useEffect(() => {
    if (!needsRead) return
    const controller = new AbortController()
    const { signal } = controller
    setReadError(null)
    queueMicrotask(async () => {
      if (signal.aborted) return
      try {
        const record = await load(id, { signal })
        if (!signal.aborted) setLatest(record)
      } catch (error) {
        if (!signal.aborted) setReadError(error)
      }
    })
    return () => controller.abort()
  }, [id, needsRead, attempt, load])

  useEffect(() => () => pending.current?.abort(), [])

  const uncertain = uncertainCodes.has(failure?.code)
    || (failure?.code === 'HTTP_ERROR' && failure.status >= 500)

  async function submit(write) {
    if (pending.current || uncertain) return
    const controller = new AbortController()
    pending.current = controller
    setSaving(true)
    setFailure(null)
    const { signal } = controller
    try {
      await write({ signal })
      if (!signal.aborted) onComplete(mode)
    } catch (error) {
      if (!signal.aborted) setFailure(error)
    } finally {
      pending.current = null
      if (!signal.aborted) setSaving(false)
    }
  }

  return {
    latest, needsRead, readError, retry: () => setAttempt(value => value + 1),
    saving, failure, uncertain, submit, isPending: () => Boolean(pending.current),
  }
}
