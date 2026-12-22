import { useAdmin } from '../context/AuthContext'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ListChecks, Plus, SearchX } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import LoadingState from '../components/ui/LoadingState'
import Notification from '../components/ui/Notification'
import Pagination from '../components/ui/Pagination'
import TaskDialog from '../components/tasks/TaskDialog'
import TaskFilters from '../components/tasks/TaskFilters'
import TaskTable from '../components/tasks/TaskTable'
import useTasks from '../hooks/useTasks'
import useTaskLookups from '../hooks/useTaskLookups'
import '../components/tasks/tasks.css'

const messages = {
  create: 'Task created successfully.',
  edit: 'Task updated successfully.',
  delete: 'Task deleted successfully.',
}

function LookupNotice({ directory, label }) {
  if (directory.loading) return <p role="status" className="text-sm text-muted">Loading {label}…</p>
  if (directory.error) return (
    <Notification tone="error">
      Unable to load {label}.{' '}
      <button type="button" className="underline" onClick={directory.retry}>Retry {label}</button>
    </Notification>
  )
  if (label === 'projects' && !directory.records.size) return (
    <Notification tone="warning">Create a project before adding tasks.{' '}
      <Link className="font-semibold underline" to="/projects">Go to Projects</Link>
    </Notification>
  )
  return null
}

export default function TasksPage() {
  const admin = useAdmin()
  const list = useTasks()
  const lookups = useTaskLookups()
  const { data, error, loading, query, change, refresh, filtered } = list
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState(null)
  const noticeRef = useRef(null)
  const page = data?.pagination
  const canCreate = admin && !lookups.projects.loading && !lookups.projects.error && lookups.projects.records.size > 0

  useEffect(() => {
    if (notice && document.activeElement === document.body) noticeRef.current?.focus()
  }, [notice])

  function open(mode, task) {
    setNotice(null)
    setDialog({ mode, task })
  }

  function completed(action) {
    setDialog(null)
    const note = filtered && action !== 'delete' ? ' Your current filters may hide this task.' : ''
    setNotice({ message: messages[action] + note, tone: 'success' })
    list.afterWrite(action)
  }

  return (
    <section className="tasks-page">
      <PageHeader title="Tasks" description={admin ? 'Manage field activities, assignments and progress.' : 'View your assigned tasks and update shared progress.'}
        action={admin && <Button disabled={!canCreate} onClick={() => open('create')}><Plus size={18} aria-hidden="true" />New Task</Button>} />
      {notice && (
        <div ref={noticeRef} tabIndex={-1} className="scroll-mt-24 rounded-xl">
          <Notification tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.message}</Notification>
        </div>
      )}
      {admin && <LookupNotice directory={lookups.projects} label="projects" />}
      <LookupNotice directory={lookups.users} label="users" />
      <Card className="task-panel">
        <TaskFilters list={list} lookups={lookups} onRefresh={() => { refresh(); lookups.refresh() }} />
        {error && data && (
          <div className="p-4">
            <Notification tone="error">
              Refresh failed. {error.message} Showing the previous results.{' '}
              <button type="button" className="font-semibold underline" onClick={refresh}>Try again</button>
            </Notification>
          </div>
        )}
        {loading && data && <p role="status" className="sr-only">Refreshing tasks…</p>}
        {!data && (error
          ? <ErrorState title="Unable to load tasks" message={error.message} onRetry={refresh} />
          : <LoadingState message="Loading tasks…" />)}
        {data && (
          <>
            {data.items.length ? (
              <TaskTable items={data.items} lookups={lookups} onOpen={open} />
            ) : filtered ? (
              <EmptyState icon={SearchX} title="No matching tasks"
                description="Try another search or clear the filters." />
            ) : (
              <EmptyState icon={ListChecks} title="No tasks yet" description={admin ? 'Add a task to plan the next field activity.' : 'No tasks assigned to you.'}
                action={canCreate && <Button variant="secondary" onClick={() => open('create')}>Create a task</Button>} />
            )}
            <footer className="task-footer">
              <span role="status"><strong>{page.totalItems}</strong> {page.totalItems === 1 ? 'task' : 'tasks'}</span>
              <div className="flex items-center gap-2">
                <label htmlFor="task-limit">Rows per page</label>
                <select id="task-limit" value={query.limit} onChange={event => change({ limit: Number(event.target.value) })}>
                  {[10, 25, 50].map(size => <option key={size}>{size}</option>)}
                </select>
              </div>
              <Pagination page={page.page} totalPages={page.totalPages} disabled={loading}
                onPageChange={next => change({ page: next })} />
            </footer>
          </>
        )}
      </Card>
      {dialog && (
        <TaskDialog key={dialog.mode} {...dialog} lookups={lookups} onComplete={completed}
          onEdit={() => open('edit', dialog.task)}
          onClose={warning => {
            setDialog(null)
            if (warning) setNotice({ message: warning, tone: 'warning' })
          }} />
      )}
    </section>
  )
}
