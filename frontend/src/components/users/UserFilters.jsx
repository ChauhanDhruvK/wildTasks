import { useRef } from 'react'
import { ArrowDown, ArrowUp, ListFilter, RefreshCw, Search, X } from 'lucide-react'
import { userTypes } from '../../config/statusConfig'
import Button from '../ui/Button'
import LoadingSpinner from '../ui/LoadingSpinner'

export default function UserFilters({ list }) {
  const { query, search, setSearch, change, refresh, loading } = list
  const input = useRef(null)
  const ascending = query.sortOrder === 'asc'
  const Direction = ascending ? ArrowUp : ArrowDown
  const order = ascending ? 'Ascending' : 'Descending'

  return (
    <div role="search" aria-label="User filters" className="user-toolbar">
      <div className="user-search">
        <Search size={18} aria-hidden="true" />
        <input aria-label="Search users" placeholder="Search by email or mobile…" autoComplete="off"
          autoCapitalize="none" spellCheck={false} ref={input} value={search}
          onChange={event => setSearch(event.target.value)} />
        {search && (
          <button type="button" aria-label="Clear search" className="absolute top-1.5 right-1 rounded-md p-2 hover:bg-surface"
            onClick={() => { setSearch(''); input.current.focus() }}>
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="user-filter">
        <ListFilter size={17} aria-hidden="true" />
        <select aria-label="Filter by type" value={query.type} onChange={event => change({ type: event.target.value })}>
          <option value="">All types</option>
          {userTypes.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div className="user-sort flex">
        <select aria-label="Sort by" value={query.sortBy} onChange={event => change({ sortBy: event.target.value })}>
          <option value="email">Email</option>
          <option value="mobile">Mobile</option>
          <option value="type">User type</option>
        </select>
        <button type="button" aria-label={order + ' order, switch to ' + (ascending ? 'descending' : 'ascending')}
          title={order + ' order'} onClick={() => change({ sortOrder: ascending ? 'desc' : 'asc' })}>
          <Direction size={18} aria-hidden="true" />
        </button>
      </div>
      <Button variant="secondary" className="user-refresh" disabled={loading} onClick={refresh} aria-label="Refresh users">
        {loading ? <LoadingSpinner size={17} /> : <RefreshCw size={16} aria-hidden="true" />}
        <span>Refresh</span>
      </Button>
    </div>
  )
}
