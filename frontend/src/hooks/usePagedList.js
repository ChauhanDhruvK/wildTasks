import { useEffect, useReducer, useState } from 'react'

// Simple lists have one filter. Tasks supplies several, including zero-valued bounds.
export default function usePagedList(loadPage, { filterKey, filterKeys = [filterKey], sortBy }) {
  const emptyFilters = Object.fromEntries(filterKeys.map(key => [key, '']))
  const [query, setQuery] = useState({
    search: '', ...emptyFilters, page: 1, limit: 10, sortBy, sortOrder: 'asc',
  })
  const [search, setSearch] = useState('')
  const [result, setResult] = useState({})
  const [revision, refresh] = useReducer(value => value + 1, 0)
  const term = search.trim()
  const debouncing = term !== query.search

  function change(patch) {
    setQuery(current => ({ ...current, page: 1, ...patch }))
  }

  function clearFilters() {
    setSearch('')
    change({ search: '', ...emptyFilters })
  }

  useEffect(() => {
    if (!debouncing) return
    const timer = setTimeout(() => change({ search: term }), term ? 300 : 0)
    return () => clearTimeout(timer)
  }, [term, debouncing])

  useEffect(() => {
    // Cancel the previous read as soon as typing starts, before the debounce elapses.
    if (debouncing) return
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      if (signal.aborted) return
      const params = Object.fromEntries(Object.entries(query).filter(([, value]) => value !== ''))
      try {
        const data = await loadPage(params, { signal })
        if (signal.aborted) return
        const last = Math.max(1, data.pagination.totalPages)
        if (query.page > last) {
          change({ page: last })
          return
        }
        setResult({ query, revision, data })
      } catch (error) {
        if (signal.aborted) return
        setResult(previous => ({
          query, revision, error, data: previous.query === query ? previous.data : undefined,
        }))
      }
    }
    queueMicrotask(load)
    return () => controller.abort()
  }, [query, revision, debouncing, loadPage])

  const data = result.query === query ? result.data : undefined
  const loading = debouncing || result.query !== query || revision !== result.revision
  function afterWrite(action) {
    // Invalidate confirmed changes even if the next read fails.
    setResult({})
    if (action === 'delete' && query.page > 1 && data?.items.length === 1) {
      change({ page: query.page - 1 })
    } else {
      refresh()
    }
  }

  return {
    query, search, setSearch, change, clearFilters, refresh, afterWrite,
    data, loading, error: loading ? null : result.error,
  }
}
