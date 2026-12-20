import { useState } from 'react'
import { Link } from 'react-router-dom'
import { displayDate } from '../projects/projectFields'
import Select from '../ui/Select'

export default function ProjectSelector({ directory, value, error, onChange }) {
  const [search, setSearch] = useState('')
  const { records, loading, error: failed, retry } = directory
  const selected = records.get(value)
  const term = search.trim().toLowerCase()
  const options = [...records.values()].filter(item =>
    item.projectId === value || item.projectName.toLowerCase().includes(term))
  const empty = !records.size && !loading && !failed
  const range = selected && displayDate(selected.startDate) + ' – ' + displayDate(selected.endDate)
  return (
    <div className="min-w-0">
      {records.size > 10 && (
        <input type="search" className="task-search-options mb-2" aria-label="Search projects"
          placeholder="Search projects…" value={search} onChange={e => setSearch(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} />
      )}
      <Select label="Project" name="projectId" value={value} onChange={e => onChange(e.target.value)}
        disabled={loading || failed || empty} error={error} required>
        <option value="">Choose a project</option>
        {value && !selected && <option disabled value={value}>{directory.label(value)}</option>}
        {options.map(project => (
          <option key={project.projectId} value={project.projectId}>
            {directory.label(project.projectId)}
          </option>
        ))}
      </Select>
      <div className="mt-1 text-sm text-muted" role="status">
        {loading ? 'Loading projects…' : failed ? (
          <>Projects unavailable. <button type="button" className="underline" onClick={retry}>Retry projects</button></>
        ) : empty ? (
          <>Create a project first. <Link className="font-semibold text-primary underline" to="/projects">Go to Projects</Link></>
        ) : range || (options.length ? 'Select a project to see its dates.' : 'No matching projects.')}
      </div>
    </div>
  )
}
