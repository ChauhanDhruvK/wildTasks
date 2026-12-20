import { LoaderCircle } from 'lucide-react'

export default function LoadingSpinner({ size = 18 }) {
  return <LoaderCircle size={size} className="motion-safe:animate-spin" aria-hidden="true" />
}
