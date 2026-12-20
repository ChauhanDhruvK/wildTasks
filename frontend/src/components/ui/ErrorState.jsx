import { CircleAlert } from 'lucide-react'
import Button from './Button'

export default function ErrorState({ title = 'Something went wrong', message, onRetry }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-5 py-10 text-center">
      <CircleAlert size={28} className="text-red-700" aria-hidden="true" />
      <h2 className="text-lg font-bold">{title}</h2>
      {message && <p className="max-w-md text-muted">{message}</p>}
      {onRetry && <Button onClick={onRetry}>Try again</Button>}
    </div>
  )
}
