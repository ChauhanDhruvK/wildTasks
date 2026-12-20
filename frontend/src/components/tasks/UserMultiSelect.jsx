import { useId, useState } from 'react'
import { Search, X } from 'lucide-react'

export function userLabel(user, id) {
  return user?.email || 'Unavailable user · ' + id.slice(-8)
}

export default function UserMultiSelect({ directory, value, error, onChange }) {
  const [search, setSearch] = useState('')
  const id = useId()
  const { records, loading, error: failed, retry } = directory
  const term = search.trim().toLowerCase()
  const matches = [...records.values()].filter(user =>
    user.email.toLowerCase().includes(term) || user.mobile.includes(term))
  const remove = id => onChange(value.filter(current => current !== id))
  return (
    <fieldset className="task-assignees" aria-describedby={error ? id : undefined}>
      <legend className="text-sm font-semibold">Assigned Users <span className="text-muted">({value.length}/100)</span></legend>
      {value.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {value.map(userId => {
            const label = userLabel(records.get(userId), userId)
            return (
              <button type="button" key={userId} aria-label={'Remove ' + label} className="task-chip"
                onClick={() => remove(userId)}>{label}<X size={14} aria-hidden="true" /></button>
            )
          })}
          <button type="button" className="px-1 text-sm font-semibold text-primary underline"
            onClick={() => onChange([])}>Clear assignments</button>
        </div>
      )}
      {error && <div id={id} className="mt-1 text-sm text-red-700">{error}</div>}
      {loading ? <p role="status">Loading users…</p> : failed ? (
        <p role="alert">Users unavailable. Assignments are preserved.{' '}
          <button type="button" onClick={retry} className="underline">Retry users</button></p>
      ) : !records.size ? (
        <p role="status">No users available. Tasks can be unassigned.</p>
      ) : (
        <div className="task-picker">
          <div className="relative">
            <Search size={16} aria-hidden="true" className="absolute left-3 top-3 text-muted" />
            <input type="search" className="task-search-options" aria-label="Search users" autoComplete="off"
              placeholder="Search by email or mobile…" value={search} spellCheck={false}
              onChange={event => setSearch(event.target.value)}
              onKeyDown={event => { if (event.key === 'Enter') event.preventDefault() }} />
          </div>
          <div className="task-options">
            {matches.map(({ userId, email }) => {
              const checked = value.includes(userId)
              return (
                <label key={userId}>
                  <input type="checkbox" checked={checked} disabled={!checked && value.length >= 100}
                    onChange={() => checked ? remove(userId) : onChange([...value, userId])} />
                  {email}
                </label>
              )
            })}
            {!matches.length && <p role="status" className="p-2 text-muted">No matching users.</p>}
          </div>
        </div>
      )}
    </fieldset>
  )
}
