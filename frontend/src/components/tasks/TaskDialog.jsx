import ProgressForm from './ProgressForm'
import { useAdmin } from '../../context/AuthContext'
import useRecordDialog from '../../hooks/useRecordDialog'
import { getTaskById, createTask, updateTask, deleteTask } from '../../services/taskService'
import ConfirmDialog from '../ui/ConfirmDialog'
import Modal from '../ui/Modal'
import ErrorState from '../ui/ErrorState'
import LoadingState from '../ui/LoadingState'
import Notification from '../ui/Notification'
import TaskForm from './TaskForm'
import TaskDetails from './TaskDetails'

const titles = { create: 'New Task', view: 'Task details', edit: 'Edit Task' }
const warning = 'The operation may have succeeded. Refresh the task list and verify the record before retrying.'

export default function TaskDialog({ mode, task, lookups, onEdit, onClose, onComplete }) {
  const admin = useAdmin()
  const id = task?.taskId
  const { latest, needsRead, readError, retry, saving, failure, uncertain, submit, isPending } =
    useRecordDialog({ mode, id, load: getTaskById, onComplete })
  const blocked = uncertain || failure?.code === 'TASK_NOT_FOUND'
  const relationshipError = ['PROJECT_NOT_FOUND', 'TASK_DATE_OUTSIDE_PROJECT', 'ASSIGNED_USER_NOT_FOUND'].includes(failure?.code)
  const feedback = saving ? (
    <span role="status" className="sr-only">{mode === 'delete' ? 'Deleting task…' : 'Saving task…'}</span>
  ) : failure && (
    <Notification tone={uncertain ? 'warning' : 'error'}>
      {uncertain ? warning : failure.message}
      {relationshipError && (
        <button type="button" onClick={lookups.refresh} className="ml-1 font-semibold underline"
          disabled={lookups.projects.loading || lookups.users.loading}>Refresh projects and users</button>
      )}
    </Notification>
  )

  function close() {
    if (!isPending()) onClose(uncertain ? warning : null)
  }

  function save(values) {
    if (blocked) return
    return submit(options => {
      if (mode === 'delete') return deleteTask(id, options)
      if (mode === 'edit') return updateTask(id, values, options)
      return createTask(values, options)
    })
  }

  if (mode === 'delete') {
    return <ConfirmDialog open title="Delete Task" confirmLabel="Delete Task"
      message={<>Delete <strong>“{task.taskName}”</strong>? This action cannot be undone.</>}
      onCancel={close} onConfirm={() => save()} loading={saving} disabled={blocked} feedback={feedback} />
  }
  return (
    <Modal open className="task-modal" title={!admin && mode === 'edit' ? 'Update progress' : titles[mode]} onClose={close} busy={saving}>
      {readError ? (
        <ErrorState title={readError.code === 'TASK_NOT_FOUND' ? 'Task not found' : 'Unable to load task'}
          message={readError.message} onRetry={retry} />
      ) : needsRead && !latest ? (
        <LoadingState message="Loading task…" />
      ) : mode === 'view' ? (
        <TaskDetails task={latest} lookups={lookups} onClose={close} onEdit={onEdit} />
      ) : !admin ? (
        <ProgressForm original={latest} saving={saving} blocked={blocked} feedback={feedback} onSave={save} onCancel={close} />
      ) : (
        <TaskForm original={latest} lookups={lookups} saving={saving} blocked={blocked} failure={failure}
          feedback={feedback} onSave={save} onCancel={close} />
      )}
    </Modal>
  )
}
