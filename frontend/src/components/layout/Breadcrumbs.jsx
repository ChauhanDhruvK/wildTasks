import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function Breadcrumbs({ title }) {
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex flex-wrap items-center gap-2 text-[15px]">
        <li className="hidden items-center gap-2 text-muted sm:flex">
          <Link to="/dashboard" className="hover:text-primary hover:underline">Workspace</Link>
          <ChevronRight size={15} aria-hidden="true" />
        </li>
        <li aria-current="page" className="font-semibold">{title}</li>
      </ol>
    </nav>
  )
}
