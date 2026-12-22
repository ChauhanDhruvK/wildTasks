import { useAdmin } from '../../context/AuthContext'
import { Pencil } from 'lucide-react'
import Button from '../ui/Button'
import StatusBadge from '../ui/StatusBadge'
import { displayDate } from './projectFields'

export default function ProjectDetails({ project, onClose, onEdit }) {
  const admin = useAdmin()
  return (
    <>
      <dl className="grid grid-cols-2 gap-5 wrap-anywhere text-sm">
        <div className="col-span-2">
          <dt className="text-muted">Project Name</dt>
          <dd className="mt-1 text-lg font-semibold">{project.projectName}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-muted">Project ID</dt>
          <dd className="mt-1 select-all font-mono text-[13px]">{project.projectId}</dd>
        </div>
        <div className="col-span-2">
          <dt className="mb-1 text-muted">Status</dt>
          <dd><StatusBadge value={project.status} /></dd>
        </div>
        <div><dt className="text-muted">Start Date</dt><dd className="mt-1 font-medium">{displayDate(project.startDate)}</dd></div>
        <div><dt className="text-muted">End Date</dt><dd className="mt-1 font-medium">{displayDate(project.endDate)}</dd></div>
      </dl>
      <div className="project-dialog-actions">
        <Button variant="secondary" onClick={onClose}>Close</Button>
        {admin && <Button onClick={onEdit}><Pencil size={16} aria-hidden="true" />Edit</Button>}
      </div>
    </>
  )
}
