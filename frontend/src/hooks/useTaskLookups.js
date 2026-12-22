import { useAuth } from '../context/AuthContext'
import { useEffect, useMemo, useReducer, useState } from 'react'
import { getAllProjects } from '../services/projectService'
import { getAllUsers } from '../services/userService'
import { isUuid } from '../services/responseChecks'

// Publish complete snapshots only. A changing page count must never look like a missing selection.
async function readAll(load, key, signal) {
  const records = new Map()
  let total, pages
  for (let page = 1; ; page++) {
    const { items, pagination } = await load({ page, limit: 100 }, { signal })
    signal.throwIfAborted()
    total ??= pagination.totalItems
    pages ??= pagination.totalPages
    if (pagination.page !== page || pagination.totalItems !== total || pagination.totalPages !== pages
      || (!items.length && total > 0)) throw new Error()
    for (const record of items) {
      const id = record[key]
      if (!isUuid(id) || records.has(id)) throw new Error()
      records.set(id, record)
    }
    if (page >= pages) break
  }
  if (records.size !== total) throw new Error()
  return records
}

function useDirectory(load, key, self) {
  const [revision, retry] = useReducer(value => value + 1, 0)
  const [result, setResult] = useState({ records: new Map() })
  useEffect(() => {
    if (self) return
    const controller = new AbortController()
    const { signal } = controller
    queueMicrotask(async () => {
      if (signal.aborted) return
      try {
        const records = await readAll(load, key, signal)
        if (!signal.aborted) setResult({ revision, records })
      } catch {
        // Keep the IDs in the draft. A partial or failed directory cannot authorize a selection.
        if (!signal.aborted) setResult({ revision, records: new Map(), error: true })
      }
    })
    return () => controller.abort()
  }, [load, key, revision, self])
  if (self) return { records: new Map([[self.userId, self]]), loading: false, error: false, retry() {} }
  const loading = result.revision !== revision
  return { records: result.records, loading, error: !loading && Boolean(result.error), retry }
}

export default function useTaskLookups() {
  const { user } = useAuth()
  const projects = useDirectory(getAllProjects, 'projectId')
  const users = useDirectory(getAllUsers, 'userId', user.type === 'user' ? user : null)
  function refresh() {
    projects.retry()
    users.retry()
  }
  // Names can repeat, even for two projects with identical dates.
  const labels = useMemo(() => {
    const names = new Set()
    const duplicates = new Set()
    for (const { projectName } of projects.records.values()) {
      if (names.has(projectName)) duplicates.add(projectName)
      names.add(projectName)
    }
    return id => {
      const name = projects.records.get(id)?.projectName
      if (!name) return 'Unavailable project · ' + id.slice(-8)
      return duplicates.has(name) ? name + ' · ' + id.slice(-8) : name
    }
  }, [projects.records])
  return { projects: { ...projects, label: labels }, users, refresh }
}
