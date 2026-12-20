import { useEffect, useRef, useState } from 'react'
import { Plus, SearchX, Users } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import LoadingState from '../components/ui/LoadingState'
import Notification from '../components/ui/Notification'
import Pagination from '../components/ui/Pagination'
import UserDialog from '../components/users/UserDialog'
import UserFilters from '../components/users/UserFilters'
import UserTable from '../components/users/UserTable'
import useUsers from '../hooks/useUsers'
import '../components/users/users.css'

const messages = {
  create: 'User created successfully.',
  edit: 'User updated successfully.',
  delete: 'User deleted successfully.',
}

export default function UsersPage() {
  const list = useUsers()
  const { data, error, loading, query, change, refresh } = list
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState(null)
  const noticeRef = useRef(null)
  const filtered = Boolean(query.search || query.type)
  const page = data?.pagination

  useEffect(() => {
    if (notice && document.activeElement === document.body) noticeRef.current?.focus()
  }, [notice])

  function open(mode, user) {
    setNotice(null)
    setDialog({ mode, user })
  }

  function completed(action) {
    setDialog(null)
    const note = filtered && action !== 'delete' ? ' Your current filters may hide this user.' : ''
    setNotice({ message: messages[action] + note, tone: 'success' })
    list.afterWrite(action)
  }

  return (
    <section className="users-page">
      <PageHeader title="Users" description="Manage team members and user information."
        action={<Button onClick={() => open('create')}><Plus size={18} aria-hidden="true" />New User</Button>} />
      {notice && (
        <div ref={noticeRef} tabIndex={-1} className="scroll-mt-24 rounded-xl">
          <Notification tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.message}</Notification>
        </div>
      )}

      <Card className="min-w-0">
        <UserFilters list={list} />
        {error && data && (
          <div className="p-4">
            <Notification tone="error">
              Refresh failed. {error.message} Showing the previous results.{' '}
              <button type="button" className="font-semibold underline" onClick={refresh}>Try again</button>
            </Notification>
          </div>
        )}
        {loading && data && <p role="status" className="sr-only">Refreshing users…</p>}
        {!data && (error
          ? <ErrorState title="Unable to load users" message={error.message} onRetry={refresh} />
          : <LoadingState message="Loading users…" />)}
        {data && (
          <>
            {data.items.length ? (
              <UserTable items={data.items} onOpen={open} />
            ) : filtered ? (
              <EmptyState icon={SearchX} title="No matching users"
                description="Try another email, mobile number or user type."
                action={<Button variant="secondary" onClick={list.clearFilters}>Clear filters</Button>} />
            ) : (
              <EmptyState icon={Users} title="No users yet" description="Add the first member of your team."
                action={<Button variant="secondary" onClick={() => open('create')}>Create a user</Button>} />
            )}
            <footer className="user-footer">
              <span role="status"><strong>{page.totalItems}</strong> {page.totalItems === 1 ? 'user' : 'users'}</span>
              <div className="flex items-center gap-2">
                <label htmlFor="user-limit">Rows per page</label>
                <select id="user-limit" value={query.limit} onChange={event => change({ limit: Number(event.target.value) })}>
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
        <UserDialog key={dialog.mode} {...dialog} onComplete={completed}
          onEdit={() => open('edit', dialog.user)}
          onClose={warning => {
            setDialog(null)
            if (warning) setNotice({ message: warning, tone: 'warning' })
          }} />
      )}
    </section>
  )
}
