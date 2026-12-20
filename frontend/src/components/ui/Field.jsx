import { useId } from 'react'

export default function Field({ as: Control, label, hint, error, id, className = '', ...props }) {
  const fallbackId = useId()
  const fieldId = id || fallbackId
  return (
    <div>
      <label className="mb-1.5 block text-sm font-semibold" htmlFor={fieldId}>{label}</label>
      <Control id={fieldId} aria-describedby={error || hint ? fieldId + '-help' : undefined}
        aria-invalid={error ? true : undefined}
        className={`w-full rounded-lg border border-line bg-white px-3 py-2.5 text-base aria-invalid:border-red-700 disabled:bg-surface disabled:text-muted ${className}`}
        {...props} />
      {(error || hint) && <p id={fieldId + '-help'} className={`mt-1 text-sm ${error ? 'text-red-700' : 'text-muted'}`}>
        {error || hint}
      </p>}
    </div>
  )
}
