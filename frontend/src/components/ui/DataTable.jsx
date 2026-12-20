import EmptyState from './EmptyState'
import LoadingState from './LoadingState'

export default function DataTable({ caption, columns, rows, rowKey = 'id', loading, emptyTitle }) {
  if (loading) return <LoadingState />
  if (!rows.length) return <EmptyState title={emptyTitle} />
  return (
    <div className="overflow-x-auto rounded-lg border border-line" role="region" aria-label={caption} tabIndex={0}>
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-surface"><tr>
          {columns.map(column => <th key={column.key} scope="col" className="px-4 py-3">{column.label}</th>)}
        </tr></thead>
        <tbody>
          {rows.map(row => (
            <tr key={row[rowKey]} className="border-t border-line">
              {columns.map(({ key, render }) => (
                <td className="px-4 py-3" key={key}>{render ? render(row) : row[key]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
