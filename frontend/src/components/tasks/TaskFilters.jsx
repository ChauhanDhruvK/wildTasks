import { useAdmin } from '../../context/AuthContext'
import { useRef, useState } from 'react'
import { ArrowDown, ArrowUp, RefreshCw, Search, SlidersHorizontal, X } from 'lucide-react'
import { taskFrequencies, taskStatuses } from '../../config/statusConfig'
import Button from '../ui/Button'
import Input from '../ui/Input'
import LoadingSpinner from '../ui/LoadingSpinner'
import Select from '../ui/Select'
import { validPercent } from './taskFields'

const sorts = {
  taskName: 'Task name', taskType: 'Task type', startDate: 'Start date', endDate: 'End date',
  taskStatus: 'Status', taskFreq: 'Frequency', taskCompletedPercentage: 'Completion',
}
const empty = { userId: '', taskType: '', minPercentage: '', maxPercentage: '' }

export default function TaskFilters({ list, lookups, onRefresh }) {
  const admin = useAdmin()
  const { query, change, search, setSearch, loading } = list
  const { projects, users } = lookups
  const input = useRef(null)
  const [expanded, setExpanded] = useState(false)
  const [extra, setExtra] = useState(empty)
  const [errors, setErrors] = useState({})
  const active = Object.keys(empty).filter(key => query[key] !== '').length
  const ascending = query.sortOrder === 'asc'
  const Direction = ascending ? ArrowUp : ArrowDown
  const order = ascending ? 'Ascending' : 'Descending'

  function clear() {
    list.clearFilters()
    setExtra(empty)
    setErrors({})
  }

  function additional(key) {
    return {
      value: extra[key], error: errors[key] && <span role="alert">{errors[key]}</span>,
      onChange: event => {
        setExtra({ ...extra, [key]: event.target.value })
        setErrors({})
      },
    }
  }

  function apply(event) {
    event.preventDefault()
    const { minPercentage: min, maxPercentage: max } = extra
    const nextErrors = {}
    for (const key of ['minPercentage', 'maxPercentage']) {
      if (extra[key] !== '' && !validPercent(extra[key])) nextErrors[key] = 'Use a whole number from 0 to 100.'
    }
    if (!Object.keys(nextErrors).length && min !== '' && max !== '' && Number(min) > Number(max)) {
      nextErrors.maxPercentage = 'Maximum must be at least the minimum.'
    }
    setErrors(nextErrors)
    if (!Object.keys(nextErrors).length) change({ ...extra, taskType: extra.taskType.trim() })
  }

  return (
    <div className="task-toolbar" role="search" aria-label="Task filters">
      <div className="task-tools">
        <div className="task-search">
          <Search size={18} aria-hidden="true" />
          <input ref={input} aria-label="Search tasks" placeholder="Search tasks…" autoComplete="off"
            value={search} onChange={event => setSearch(event.target.value)} />
          {search && <button type="button" aria-label="Clear search" onClick={() => { setSearch(''); input.current.focus() }}>
            <X size={16} aria-hidden="true" />
          </button>}
        </div>
        <div className="task-sort">
          <label htmlFor="task-sort">Sort by</label>
          <select id="task-sort" value={query.sortBy} onChange={event => change({ sortBy: event.target.value })}>
            {Object.entries(sorts).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button type="button" title={order + ' order'} aria-label={order + ' order, switch to ' + (ascending ? 'descending' : 'ascending')}
            onClick={() => change({ sortOrder: ascending ? 'desc' : 'asc' })}><Direction size={18} aria-hidden="true" /></button>
        </div>
        <Button className="task-refresh" variant="secondary" disabled={loading} onClick={onRefresh} aria-label="Refresh tasks">
          {loading ? <LoadingSpinner size={17} /> : <RefreshCw size={16} aria-hidden="true" />}<span>Refresh</span>
        </Button>
      </div>
      <div className="task-filters">
        <select aria-label="Filter by project" value={query.projectId} disabled={projects.loading || projects.error}
          onChange={event => change({ projectId: event.target.value })}>
          <option value="">All projects</option>
          {query.projectId && !projects.records.has(query.projectId) && <option value={query.projectId}>Unavailable project</option>}
          {[...projects.records.values()].map(p => <option key={p.projectId} value={p.projectId}>{projects.label(p.projectId)}</option>)}
        </select>
        <select aria-label="Filter by status" value={query.taskStatus} onChange={event => change({ taskStatus: event.target.value })}>
          <option value="">All statuses</option>
          {taskStatuses.map(value => <option key={value}>{value}</option>)}
        </select>
        <select aria-label="Filter by frequency" value={query.taskFreq} onChange={event => change({ taskFreq: event.target.value })}>
          <option value="">All frequencies</option>
          {taskFrequencies.map(value => <option key={value}>{value}</option>)}
        </select>
        <Button variant="secondary" aria-expanded={expanded} aria-controls="task-extra"
          onClick={() => setExpanded(!expanded)}><SlidersHorizontal size={16} aria-hidden="true" />
          More filters{active > 0 && ' (' + active + ')'}
        </Button>
        <button className="task-clear" type="button" onClick={clear}>Clear filters</button>
      </div>
      <form id="task-extra" hidden={!expanded} noValidate onSubmit={apply}>
        {admin && <Select label="Assigned user" disabled={users.loading || users.error} {...additional('userId')}>
          <option value="">All users</option>
          {extra.userId && !users.records.has(extra.userId) && <option value={extra.userId}>Unavailable user</option>}
          {[...users.records.values()].map(u => <option key={u.userId} value={u.userId}>{u.email}</option>)}
        </Select>}
        <Input label="Task type" placeholder="Exact type" {...additional('taskType')} />
        <Input label="Minimum %" type="number" min={0} max={100} step={1} {...additional('minPercentage')} />
        <Input label="Maximum %" type="number" min={0} max={100} step={1} {...additional('maxPercentage')} />
        <Button type="submit">Apply filters</Button>
      </form>
    </div>
  )
}
