import { CircleAlert, CircleCheck, X } from 'lucide-react'

export default function Notification({ children, tone = 'success', onDismiss }) {
  const success = tone === 'success'
  const Icon = success ? CircleCheck : CircleAlert
  const style = success ? 'border-emerald-200 bg-emerald-50 text-forest'
    : tone === 'warning' ? 'border-amber-200 bg-amber-50 text-amber-950'
      : 'border-red-200 bg-red-50 text-red-900'
  return (
    <div className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ` + style}>
      <Icon size={18} className="mt-px" aria-hidden="true" />
      <div role={success ? 'status' : 'alert'} className="min-w-0 flex-1">{children}</div>
      {onDismiss && (
        <button type="button" aria-label="Dismiss notification" className="-m-2 rounded-md p-2" onClick={onDismiss}>
          <X size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
