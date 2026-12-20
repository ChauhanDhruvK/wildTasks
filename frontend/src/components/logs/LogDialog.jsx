import useRecordDialog from '../../hooks/useRecordDialog'
import { getLogById, createLog, updateLog, deleteLog } from '../../services/logService'
import Modal from '../ui/Modal'
import ConfirmDialog from '../ui/ConfirmDialog'
import ErrorState from '../ui/ErrorState'
import LoadingState from '../ui/LoadingState'
import Notification from '../ui/Notification'
import { logLabel } from './logFields'
import LogForm from './LogForm'
import LogDetails from './LogDetails'

const titles = { create: 'New Field Log', view: 'Field log details', edit: 'Edit Field Log' }
const warning = 'The operation may have succeeded. Refresh the field log list and verify the record before retrying.'

export default function LogDialog({ mode, log, onEdit, onClose, onComplete }) {
  const id = log?.id
  const { latest, needsRead, readError, retry, saving, failure, uncertain, submit, isPending } =
    useRecordDialog({ mode, id, load: getLogById, onComplete })
  const blocked = uncertain || failure?.code === 'LOG_NOT_FOUND'
  const feedback = saving ? (
    <span role="status" className="sr-only">{mode === 'delete' ? 'Deleting field log…' : 'Saving field log…'}</span>
  ) : failure && (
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
      ? updateLog(id, values, options)
      : createLog(values, options))
  }

  if (mode === 'delete') {
    return (
      <ConfirmDialog open title="Delete Field Log" confirmLabel="Delete Field Log"
        message={<>Delete <strong>{logLabel(log)}</strong>? This action cannot be undone.</>}
        onCancel={close} onConfirm={() => { if (!blocked) submit(options => deleteLog(id, options)) }}
        loading={saving} disabled={blocked} feedback={feedback} />
    )
  }

  return (
    <Modal open className="log-modal" title={titles[mode]} onClose={close} busy={saving}>
      {readError ? (
        <ErrorState title={readError.code === 'LOG_NOT_FOUND' ? 'Field log not found' : 'Unable to load field log'}
          message={readError.message} onRetry={retry} />
      ) : needsRead && !latest ? (
        <LoadingState message="Loading field log…" />
      ) : mode === 'view' ? (
        <LogDetails log={latest} onEdit={onEdit} onClose={close} />
      ) : (
        <LogForm original={latest} saving={saving} blocked={blocked} failure={failure}
          feedback={feedback} onSave={save} onCancel={close} />
      )}
    </Modal>
  )
}
