import LoadingSpinner from './LoadingSpinner'

export default function LoadingState({ message = 'Loading…' }) {
  return <div role="status" className="flex items-center justify-center gap-2 p-8 text-muted">
    <LoadingSpinner /> {message}
  </div>
}
