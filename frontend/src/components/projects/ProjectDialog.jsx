import useRecordDialog from '../../hooks/useRecordDialog'
import { getProjectById, createProject, updateProject, deleteProject } from '../../services/projectService'
import Modal from '../ui/Modal'
import ConfirmDialog from '../ui/ConfirmDialog'
import ErrorState from '../ui/ErrorState'
import LoadingState from '../ui/LoadingState'
import Notification from '../ui/Notification'
import ProjectForm from './ProjectForm'
import ProjectDetails from './ProjectDetails'

const titles = { create: 'New Project', view: 'Project details', edit: 'Edit Project' }
const warning = 'The operation may have succeeded. Refresh the list and verify the project before retrying.'

export default function ProjectDialog({ mode, project, onEdit, onClose, onComplete }) {
  const id = project?.projectId
  const { latest, needsRead, readError, retry, saving, failure, uncertain, submit, isPending } =
    useRecordDialog({ mode, id, load: getProjectById, onComplete })
  const blocked = uncertain || ['PROJECT_NOT_FOUND', 'PROJECT_HAS_TASKS'].includes(failure?.code)
  const feedback = saving ? (
    <span role="status" className="sr-only">{mode === 'delete' ? 'Deleting project…' : 'Saving project…'}</span>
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
    return submit(options => {
      if (mode === 'delete') return deleteProject(id, options)
      if (mode === 'edit') return updateProject(id, values, options)
      return createProject(values, options)
    })
  }

  if (mode === 'delete') {
    return (
      <ConfirmDialog open title="Delete Project" confirmLabel="Delete Project"
        message={<>Delete <strong>“{project.projectName}”</strong>? This action cannot be undone.</>}
        onCancel={close} onConfirm={() => save()} loading={saving} disabled={blocked} feedback={feedback} />
    )
  }

  return (
    <Modal open title={titles[mode]} onClose={close} busy={saving}>
      {readError ? (
        <ErrorState title={readError.code === 'PROJECT_NOT_FOUND' ? 'Project not found' : 'Unable to load project'}
          message={readError.message} onRetry={retry} />
      ) : needsRead && !latest ? (
        <LoadingState message="Loading project…" />
      ) : mode === 'view' ? (
        <ProjectDetails project={latest} onEdit={onEdit} onClose={close} />
      ) : (
        <ProjectForm original={latest} onSave={save} onCancel={close} saving={saving}
          blocked={blocked} feedback={feedback} serverErrors={failure?.errors} />
      )}
    </Modal>
  )
}
