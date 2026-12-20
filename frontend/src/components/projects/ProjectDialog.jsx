import { useEffect, useRef, useState } from 'react'
import { getProjectById, createProject, updateProject, deleteProject } from '../../services/projectService'
import Modal from '../ui/Modal'
import ConfirmDialog from '../ui/ConfirmDialog'
import ErrorState from '../ui/ErrorState'
import LoadingState from '../ui/LoadingState'
import Notification from '../ui/Notification'
import ProjectForm from './ProjectForm'
import ProjectDetails from './ProjectDetails'

const titles = { create: 'New Project', view: 'Project details', edit: 'Edit Project' }
const uncertainCodes = new Set(['TIMEOUT', 'AMBIGUOUS_WRITE_RESULT', 'NETWORK_ERROR', 'INVALID_RESPONSE'])
const warning = 'The operation may have succeeded. Refresh the list and verify the project before retrying.'

export default function ProjectDialog({ mode, project, onEdit, onClose, onComplete }) {
  const id = project?.projectId
  const [latest, setLatest] = useState(null)
  const [readError, setReadError] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState(null)
  const pending = useRef(null)
  const needsRead = mode === 'view' || mode === 'edit'

  useEffect(() => {
    if (!needsRead) return
    const controller = new AbortController()
    const { signal } = controller
    setReadError(null)
    queueMicrotask(async () => {
      if (signal.aborted) return
      try {
        const record = await getProjectById(id, { signal })
        if (!signal.aborted) setLatest(record)
      } catch (error) {
        if (!signal.aborted) setReadError(error)
      }
    })
    return () => controller.abort()
  }, [id, needsRead, attempt])

  useEffect(() => () => pending.current?.abort(), [])

  const uncertain = uncertainCodes.has(failure?.code)
    || (failure?.code === 'HTTP_ERROR' && failure.status >= 500)
  const blocked = uncertain || ['PROJECT_NOT_FOUND', 'PROJECT_HAS_TASKS'].includes(failure?.code)
  const feedback = saving ? (
    <span role="status" className="sr-only">{mode === 'delete' ? 'Deleting project…' : 'Saving project…'}</span>
  ) : failure && (
    <Notification tone={uncertain ? 'warning' : 'error'}>
      {uncertain ? warning : failure.message}
    </Notification>
  )

  function close() {
    if (!pending.current) onClose(uncertain ? warning : null)
  }

  async function save(values) {
    if (pending.current || blocked) return
    const controller = new AbortController()
    pending.current = controller
    setSaving(true)
    setFailure(null)
    const { signal } = controller
    try {
      if (mode === 'delete') await deleteProject(id, { signal })
      else if (mode === 'edit') await updateProject(id, values, { signal })
      else await createProject(values, { signal })
      if (!signal.aborted) onComplete(mode)
    } catch (error) {
      if (!signal.aborted) setFailure(error)
    } finally {
      pending.current = null
      if (!signal.aborted) setSaving(false)
    }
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
          message={readError.message} onRetry={() => setAttempt(value => value + 1)} />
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
