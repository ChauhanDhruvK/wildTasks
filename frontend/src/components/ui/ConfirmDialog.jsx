import { useId, useRef } from 'react'
import Modal from './Modal'
import Button from './Button'

export default function ConfirmDialog({ open, title, message, onCancel, onConfirm,
  confirmLabel = 'Confirm', loading = false }) {
  const cancel = useRef(null)
  const descriptionId = useId()
  return (
    <Modal open={open} role="alertdialog" onClose={onCancel} title={title} initialFocus={cancel}
      descriptionId={descriptionId}>
      <p id={descriptionId} className="text-muted">{message}</p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button variant="secondary" ref={cancel} onClick={onCancel}>Cancel</Button>
        <Button variant="danger" onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
      </div>
    </Modal>
  )
}
