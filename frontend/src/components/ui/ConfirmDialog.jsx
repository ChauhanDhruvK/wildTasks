import { useId, useRef } from 'react'
import Modal from './Modal'
import Button from './Button'

export default function ConfirmDialog({ open, title, message, onCancel, onConfirm,
  confirmLabel = 'Confirm', loading = false, disabled = false, feedback }) {
  const cancel = useRef(null)
  const descriptionId = useId()
  return (
    <Modal open={open} role="alertdialog" onClose={onCancel} title={title} initialFocus={cancel}
      descriptionId={descriptionId} busy={loading}>
      <p id={descriptionId} className="wrap-anywhere text-muted">{message}</p>
      {feedback && <div className="mt-4">{feedback}</div>}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button variant="secondary" ref={cancel} disabled={loading} onClick={onCancel}>Cancel</Button>
        <Button variant="danger" onClick={onConfirm} loading={loading} disabled={disabled}>{confirmLabel}</Button>
      </div>
    </Modal>
  )
}
