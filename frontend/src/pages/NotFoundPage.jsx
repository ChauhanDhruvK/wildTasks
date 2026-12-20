import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import Card from '../components/ui/Card'

export default function NotFoundPage() {
  return (
    <Card className="px-5 py-16 text-center">
      <p className="text-5xl font-bold text-primary">404</p>
      <h1 className="my-4 text-2xl font-bold">Page not found</h1>
      <p className="text-muted">Check the address or return to your workspace.</p>
      <Link to="/dashboard" className="mt-6 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white hover:bg-forest">
        <ArrowLeft size={17} aria-hidden="true" />Return to dashboard
      </Link>
    </Card>
  )
}
