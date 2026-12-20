import { useRef } from 'react'
import { ArrowDown, ArrowUp, ListFilter, RefreshCw, Search, X } from 'lucide-react'
import { projectStatuses } from '../../config/statusConfig'
import Button from '../ui/Button'
import LoadingSpinner from '../ui/LoadingSpinner'

export default function ProjectFilters({ list }) {
  const { search, setSearch, change, query, loading, refresh } = list
  const input = useRef(null)
  const ascending = query.sortOrder === 'asc'
  const Direction = ascending ? ArrowUp : ArrowDown
  const order = ascending ? 'Ascending' : 'Descending'

  return (
    <div className="project-toolbar" role="search" aria-label="Project filters">
      <div className="project-search">
        <Search size={18} aria-hidden="true" />
        <input aria-label="Search projects" placeholder="Search projects…" ref={input}
          value={search} onChange={event => setSearch(event.target.value)} />
        {search && (
          <button type="button" aria-label="Clear search" onClick={() => { setSearch(''); input.current.focus() }}>
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="project-status-filter">
        <ListFilter size={17} aria-hidden="true" />
        <select aria-label="Filter by status" value={query.status} onChange={event => change({ status: event.target.value })}>
          <option value="">All statuses</option>
          {projectStatuses.map(value => <option key={value}>{value}</option>)}
        </select>
      </div>
      <div className="project-sort">
        <select aria-label="Sort by" value={query.sortBy} onChange={event => change({ sortBy: event.target.value })}>
          <option value="projectName">Project name</option>
          <option value="status">Status</option>
          <option value="startDate">Start date</option>
          <option value="endDate">End date</option>
        </select>
        <button type="button" aria-label={order + ' order, switch to ' + (ascending ? 'descending' : 'ascending')}
          title={order + ' order'} onClick={() => change({ sortOrder: ascending ? 'desc' : 'asc' })}>
          <Direction size={18} aria-hidden="true" />
        </button>
      </div>
      <Button variant="secondary" className="project-refresh" disabled={loading} onClick={refresh} aria-label="Refresh projects">
        {loading ? <LoadingSpinner size={17} /> : <RefreshCw size={16} aria-hidden="true" />}
        <span>Refresh</span>
      </Button>
    </div>
  )
}
