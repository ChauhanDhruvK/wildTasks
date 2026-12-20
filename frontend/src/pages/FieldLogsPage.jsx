import { useEffect, useRef, useState } from 'react'
import { Plus, SearchX, NotebookPen } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import LoadingState from '../components/ui/LoadingState'
import Notification from '../components/ui/Notification'
import Pagination from '../components/ui/Pagination'
import LogDialog from '../components/logs/LogDialog'
import LogFilters from '../components/logs/LogFilters'
import LogTable from '../components/logs/LogTable'
import useLogs from '../hooks/useLogs'
import '../components/logs/logs.css'

const messages = {
  create: 'Field log created successfully.',
  edit: 'Field log updated successfully.',
  delete: 'Field log deleted successfully.',
}

export default function FieldLogsPage() {
  const list = useLogs()
  const { data, error, loading, query, change, refresh } = list
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState(null)
  const noticeRef = useRef(null)
  const { filtered } = list
  const page = data?.pagination

  useEffect(() => {
    if (notice && document.activeElement === document.body) noticeRef.current?.focus()
  }, [notice])

  function open(mode, log) {
    setNotice(null)
    setDialog({ mode, log })
  }

  function completed(action) {
    setDialog(null)
    const note = filtered && action !== 'delete' ? ' Your current filters may hide this field log.' : ''
    setNotice({ message: messages[action] + note, tone: 'success' })
    list.afterWrite(action)
  }

  return (
    <section className="logs-page">
      <PageHeader title="Field Logs" description="Manage field observations and survey records."
        action={<Button onClick={() => open('create')}><Plus size={18} aria-hidden="true" />New Field Log</Button>} />
      {notice && (
        <div ref={noticeRef} tabIndex={-1} className="scroll-mt-24 rounded-xl">
          <Notification tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.message}</Notification>
        </div>
      )}

      <Card className="log-panel">
        <LogFilters list={list} />
        {error && data && (
          <div className="p-4">
            <Notification tone="error">
              Refresh failed. {error.message} Showing the previous results.{' '}
              <button type="button" className="font-semibold underline" onClick={refresh}>Try again</button>
            </Notification>
          </div>
        )}
        {loading && data && <p role="status" className="sr-only">Refreshing field logs…</p>}
        {!data && (error
          ? <ErrorState title="Unable to load field logs" message={error.message} onRetry={refresh} />
          : <LoadingState message="Loading field logs…" />)}
        {data && (
          <>
            {data.items.length ? (
              <LogTable items={data.items} onOpen={open} />
            ) : filtered ? (
              <EmptyState icon={SearchX} title="No matching field logs"
                description="Try another search or clear the filters." />
            ) : (
              <EmptyState icon={NotebookPen} title="No field logs yet" description="Record your first field observation."
                action={<Button variant="secondary" onClick={() => open('create')}>Create a field log</Button>} />
            )}
            <footer className="log-footer">
              <span role="status"><strong>{page.totalItems}</strong> {page.totalItems === 1 ? 'log' : 'logs'}</span>
              <div className="flex items-center gap-2">
                <label htmlFor="log-limit">Rows per page</label>
                <select id="log-limit" value={query.limit} onChange={event => change({ limit: Number(event.target.value) })}>
                  {[10, 25, 50].map(size => <option key={size}>{size}</option>)}
                </select>
              </div>
              <Pagination page={page.page} totalPages={page.totalPages}
                disabled={loading} onPageChange={next => change({ page: next })} />
            </footer>
          </>
        )}
      </Card>

      {dialog && (
        <LogDialog key={dialog.mode} {...dialog} onComplete={completed}
          onEdit={() => open('edit', dialog.log)}
          onClose={warning => {
            setDialog(null)
            if (warning) setNotice({ message: warning, tone: 'warning' })
          }} />
      )}
    </section>
  )
}
