import { useRef, useState } from 'react'
import { ArrowDown, ArrowUp, RefreshCw, Search, SlidersHorizontal, X } from 'lucide-react'
import Button from '../ui/Button'
import LoadingSpinner from '../ui/LoadingSpinner'
import { labels, limits, textFilters } from './logFields'

const flags = { hasLocation: 'location', hasPhoto: 'photo' }
const keys = [...textFilters, ...Object.keys(flags)]

export default function LogFilters({ list }) {
  const { query, change, search, setSearch, refresh, loading } = list
  const [expanded, setExpanded] = useState(false)
  const form = useRef(null)
  const input = useRef(null)
  const ascending = query.sortOrder === 'asc'
  const Direction = ascending ? ArrowUp : ArrowDown
  const active = keys.slice(3).filter(key => query[key] !== '').length

  function apply(event) {
    event.preventDefault()
    const data = new FormData(form.current)
    change(Object.fromEntries(keys.map(key => [key, data.get(key).trim()])))
  }

  function filter(key) {
    return <input key={key} name={key} aria-label={'Filter by ' + labels[key]} placeholder={labels[key]}
      maxLength={limits[key]} defaultValue="" />
  }

  return (
    <div className="log-toolbar" role="search" aria-label="Field log filters">
      <div className="log-tools">
        <div className="log-search">
          <Search size={17} aria-hidden="true" />
          <input ref={input} aria-label="Search field logs" placeholder="Search field logs…" autoComplete="off"
            value={search} onChange={e => setSearch(e.target.value)} />
          {search && <button aria-label="Clear search" type="button" onClick={() => { setSearch(''); input.current.focus() }}>
            <X size={16} />
          </button>}
        </div>
        <div className="log-sort">
          <label htmlFor="log-sort">Sort by</label>
          <select id="log-sort" value={query.sortBy} onChange={e => change({ sortBy: e.target.value })}>
            {[...textFilters, 'lat', 'long'].map(key => <option key={key} value={key}>{labels[key]}</option>)}
          </select>
          <button type="button" aria-label={ascending ? 'Sort descending' : 'Sort ascending'}
            onClick={() => change({ sortOrder: ascending ? 'desc' : 'asc' })}><Direction size={17} /></button>
        </div>
        <Button className="log-refresh" variant="secondary" disabled={loading} onClick={refresh} aria-label="Refresh field logs">
          {loading ? <LoadingSpinner size={16} /> : <RefreshCw size={16} />}<span>Refresh</span>
        </Button>
      </div>
      <form autoComplete="off" ref={form} onSubmit={apply}>
        <div className="log-filters">
          {textFilters.slice(0, 3).map(filter)}
          <Button variant="secondary" aria-controls="log-extra" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            <SlidersHorizontal size={16} />More filters{active > 0 && ' (' + active + ')'}
          </Button>
        </div>
        <div id="log-extra" hidden={!expanded}>
          {textFilters.slice(3).map(filter)}
          {Object.entries(flags).map(([key, label]) => (
            <select key={key} name={key} aria-label={'Filter by ' + label + ' availability'}>
              <option value="">Any {label} status</option>
              <option value="true">With {label}</option>
              <option value="false">Without {label}</option>
            </select>
          ))}
        </div>
        <div className="log-apply">
          <button type="button" className="font-semibold text-primary hover:underline" onClick={() => {
            form.current.reset()
            list.clearFilters()
          }}>Clear filters</button>
          <Button type="submit" variant="secondary">Apply filters</Button>
        </div>
      </form>
    </div>
  )
}
