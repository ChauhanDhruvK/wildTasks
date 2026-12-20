import useRecordDialog from '../../hooks/useRecordDialog'
import { getUserById, createUser, updateUser, deleteUser } from '../../services/userService'
import Modal from '../ui/Modal'
import ConfirmDialog from '../ui/ConfirmDialog'
import ErrorState from '../ui/ErrorState'
import LoadingState from '../ui/LoadingState'
import Notification from '../ui/Notification'
import UserForm from './UserForm'
import UserDetails from './UserDetails'

const titles = { create: 'New User', view: 'User details', edit: 'Edit User' }
const warning = 'The operation may have succeeded. Refresh the user list and verify the record before retrying.'

export default function UserDialog({ mode, user, onEdit, onClose, onComplete }) {
  const id = user?.userId
  const { latest, needsRead, readError, retry, saving, failure, uncertain, submit, isPending } =
    useRecordDialog({ mode, id, load: getUserById, onComplete })
  const blocked = uncertain || ['USER_NOT_FOUND', 'USER_ASSIGNED_TO_TASKS'].includes(failure?.code)
  const feedback = saving ? (
    <span role="status" className="sr-only">{mode === 'delete' ? 'Deleting user…' : 'Saving user…'}</span>
  ) : failure && failure.code !== 'DUPLICATE_EMAIL' && (
    <Notification tone={uncertain ? 'warning' : 'error'}>
      {uncertain ? warning : failure.message}
    </Notification>
  )

  function close() {
    if (!isPending()) onClose(uncertain ? warning : null)
  }

  function save(values) {
    if (blocked) return
    return submit(options => mode === 'edit'
      ? updateUser(id, values, options)
      : createUser(values, options))
  }

  if (mode === 'delete') {
    return (
      <ConfirmDialog open title="Delete User" confirmLabel="Delete User"
        message={<>Delete <strong>“{user.email}”</strong>? This action cannot be undone.</>}
        onCancel={close} onConfirm={() => { if (!blocked) submit(options => deleteUser(id, options)) }}
        loading={saving} disabled={blocked} feedback={feedback} />
    )
  }

  return (
    <Modal open title={titles[mode]} onClose={close} busy={saving}>
      {readError ? (
        <ErrorState title={readError.code === 'USER_NOT_FOUND' ? 'User not found' : 'Unable to load user'}
          message={readError.message} onRetry={retry} />
      ) : needsRead && !latest ? (
        <LoadingState message="Loading user…" />
      ) : mode === 'view' ? (
        <UserDetails user={latest} onEdit={onEdit} onClose={close} />
      ) : (
        <UserForm original={latest} saving={saving} blocked={blocked} failure={failure}
          feedback={feedback} onSave={save} onCancel={close} />
      )}
    </Modal>
  )
}
