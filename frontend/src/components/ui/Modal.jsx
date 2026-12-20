import { useId, useLayoutEffect, useRef } from 'react'
import { X } from 'lucide-react'

// A native modal dialog keeps focus inside and makes the rest of the page inert.
export function DialogSurface({ children, onClose, initialFocus, ...props }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const dialog = ref.current
    const opener = document.activeElement
    const overflow = document.body.style.overflow
    dialog.showModal()
    document.body.style.overflow = 'hidden'
    initialFocus?.current?.focus()
    return () => {
      dialog.close()
      document.body.style.overflow = overflow
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [initialFocus])

  function dismiss(event) {
    event.preventDefault()
    onClose()
  }

  return (
    <dialog ref={ref} {...props} aria-modal="true" onCancel={dismiss}
      onKeyDown={event => { if (event.key === 'Escape') dismiss(event) }}
      onClick={event => { if (event.target === event.currentTarget) onClose() }}>
      {children}
    </dialog>
  )
}

export default function Modal({ open, onClose, title, children, initialFocus, descriptionId, role = 'dialog', busy = false, className = '' }) {
  const heading = useId()
  if (!open) return null
  return (
    <DialogSurface className={'modal ' + className} aria-labelledby={heading} aria-describedby={descriptionId} role={role}
      onClose={() => { if (!busy) onClose() }} initialFocus={initialFocus}>
      <div className="p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id={heading} className="text-xl font-bold">{title}</h2>
          <button type="button" className="icon-button" aria-label="Close dialog" disabled={busy} onClick={onClose}>
            <X aria-hidden="true" size={21} />
          </button>
        </div>
        {children}
      </div>
    </DialogSurface>
  )
}
