import Card from '../ui/Card'

const colors = { 'Yet to start': '#a7b9c5', 'In progress': '#4382ce', Hold: '#e6a33b', Completed: '#16805a' }

export function percent(value) {
  return value == null ? '—' : value + '%'
}

export function StatusChart({ title, rows, total, children }) {
  let offset = 0
  return (
    <Card as="section" aria-label={title} className="dash-panel">
      <h2>{title}</h2>
      <div className="dash-chart">
        <div className="dash-ring">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            {total > 0 && rows.map(({ label, count }) => {
              const size = count * 100 / total
              const start = offset
              offset += size
              return count > 0 && <circle key={label} cx="60" cy="60" r="50" fill="none" pathLength="100"
                transform="rotate(-90 60 60)" strokeWidth="15" stroke={colors[label]}
                strokeDasharray={size + ' ' + (100 - size)} strokeDashoffset={-start} />
            })}
          </svg>
          <div><strong>{total}</strong>{total ? 'Total' : 'No data'}</div>
        </div>
        <dl>
          {rows.map(({ label, count }) => <div key={label}>
            <dt><i style={{ backgroundColor: colors[label] }} />{label}</dt><dd>{count}</dd>
          </div>)}
        </dl>
      </div>
      <div className="dash-note">{children}</div>
    </Card>
  )
}

export function Bars({ title, rows }) {
  const max = rows.reduce((n, row) => Math.max(n, row.count), 0)
  return (
    <section aria-label={title} className="dash-bars">
      <h3>{title}</h3>
      {!max && <p>No data</p>}
      <dl tabIndex={rows.length > 5 ? 0 : undefined}>
        {rows.map(({ label, count }) => <div key={label}>
          <dt>{label || 'Not specified'}</dt>
          <dd><span aria-hidden="true"><i style={{ width: (max ? count / max * 100 : 0) + '%' }} /></span>{count}</dd>
        </div>)}
      </dl>
    </section>
  )
}

export function Progress({ value }) {
  return value == null ? 'No tasks' : <div className="dash-progress">
    <progress max="100" value={value} aria-label="Average task completion" />{percent(value)}
  </div>
}
