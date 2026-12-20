import { Inbox } from 'lucide-react'

export default function EmptyState({ icon: Icon = Inbox, title = 'No results', description, action }) {
  return (
    <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
      <Icon size={32} className="text-primary" aria-hidden="true" />
      <h2 className="text-lg font-bold">{title}</h2>
      {description && <p className="max-w-md text-muted">{description}</p>}
      {action}
    </div>
  )
}
