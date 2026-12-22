import { useAdmin } from '../context/AuthContext'
import { useEffect, useRef, useState } from 'react'
import { FolderOpen, Plus, SearchX } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import LoadingState from '../components/ui/LoadingState'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import Notification from '../components/ui/Notification'
import Pagination from '../components/ui/Pagination'
import ProjectTable from '../components/projects/ProjectTable'
import ProjectFilters from '../components/projects/ProjectFilters'
import ProjectDialog from '../components/projects/ProjectDialog'
import useProjects from '../hooks/useProjects'
import '../components/projects/projects.css'

const successMessages = {
  create: 'Project created successfully.',
  edit: 'Project updated successfully.',
  delete: 'Project deleted successfully.',
}

export default function ProjectsPage() {
  const admin = useAdmin()
  const list = useProjects()
  const { data, error, loading, query, change, refresh } = list
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState(null)
  const filtered = Boolean(query.search || query.status)
  const noticeRef = useRef(null)

  useEffect(() => {
    // A successful edit or deletion may remove the button that opened the dialog.
    if (notice && document.activeElement === document.body) noticeRef.current?.focus()
  }, [notice])

  function open(mode, project) {
    setNotice(null)
    setDialog({ mode, project })
  }

  function completed(action) {
    setDialog(null)
    const hidden = filtered && action !== 'delete' ? ' Your current filters may hide this project.' : ''
    setNotice({ message: successMessages[action] + hidden, tone: 'success' })
    list.afterWrite(action)
  }

  return (
    <section className="projects-page">
      <PageHeader title="Projects" description="Manage project plans and timelines."
        action={admin && <Button onClick={() => open('create')}><Plus size={18} aria-hidden="true" />New Project</Button>} />

      {notice && (
        <div ref={noticeRef} tabIndex={-1} className="scroll-mt-24 rounded-xl">
          <Notification tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.message}</Notification>
        </div>
      )}
      <Card className="project-panel">
        <ProjectFilters list={list} />
        {error && data && (
          <div className="p-4">
            <Notification tone="error">
              Refresh failed. {error.message} Showing the previous results.{' '}
              <button type="button" className="font-semibold underline" onClick={refresh}>Try again</button>
            </Notification>
          </div>
        )}
        {loading && data && <p role="status" className="sr-only">Refreshing projects…</p>}
        {!data && (error
          ? <ErrorState title="Unable to load projects" message={error.message} onRetry={refresh} />
          : <LoadingState message="Loading projects…" />)}

        {data && (
          <>
            {data.items.length ? (
              <ProjectTable items={data.items} onOpen={open} />
            ) : filtered ? (
              <EmptyState icon={SearchX} title="No matching projects"
                description="Try another project name or status."
                action={<Button variant="secondary" onClick={list.clearFilters}>Clear filters</Button>} />
            ) : (
              <EmptyState icon={FolderOpen} title="No projects yet"
                description="Create your first project to start planning its timeline."
                action={admin && <Button variant="secondary" onClick={() => open('create')}>Create a project</Button>} />
            )}
            <footer className="project-footer">
              <span role="status">
                <strong>{data.pagination.totalItems}</strong> {data.pagination.totalItems === 1 ? 'project' : 'projects'}
              </span>
              <div className="project-page-size">
                <label htmlFor="project-limit">Rows per page</label>
                <select id="project-limit" value={query.limit} onChange={event => change({ limit: Number(event.target.value) })}>
                  {[10, 25, 50].map(size => <option key={size}>{size}</option>)}
                </select>
              </div>
              <Pagination page={data.pagination.page} totalPages={data.pagination.totalPages}
                disabled={loading} onPageChange={page => change({ page })} />
            </footer>
          </>
        )}
      </Card>

      {dialog && (
        <ProjectDialog key={dialog.mode} {...dialog} onComplete={completed}
          onEdit={() => open('edit', dialog.project)}
          onClose={warning => {
            setDialog(null)
            if (warning) setNotice({ message: warning, tone: 'warning' })
          }} />
      )}
    </section>
  )
}
