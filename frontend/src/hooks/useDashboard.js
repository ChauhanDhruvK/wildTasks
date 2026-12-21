import { useEffect, useReducer, useState } from 'react'
import { getDashboardSummary } from '../services/dashboardService'

export default function useDashboard() {
  const [query, setQuery] = useState({})
  const [revision, refresh] = useReducer(n => n + 1, 0)
  const [result, setResult] = useState({})
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    queueMicrotask(async () => {
      if (signal.aborted) return
      try {
        const data = await getDashboardSummary(query, { signal })
        if (!signal.aborted) setResult({ data, query, revision })
      } catch (error) {
        if (!signal.aborted) setResult(previous => ({ ...previous, error, failedQuery: query, revision }))
      }
    })
    return () => controller.abort()
  }, [query, revision])

  function filter(key, value) {
    setQuery(current => ({ ...current, [key]: value || undefined }))
  }
  const loading = result.revision !== revision || (result.error ? result.failedQuery : result.query) !== query
  return {
    query, filter, clear: () => setQuery({}), refresh, loading,
    error: loading ? null : result.error,
    data: query === result.query ? result.data : undefined,
    // Global cards and filter choices are independent of the selected task subset.
    global: result.data,
  }
}
