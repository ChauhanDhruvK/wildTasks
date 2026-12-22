import { useAdmin } from '../../context/AuthContext'
import { Eye, FolderClosed, Pencil, Trash2 } from 'lucide-react'
import DataTable from '../ui/DataTable'
import StatusBadge from '../ui/StatusBadge'
import { displayDate } from './projectFields'

const actions = [
  { label: 'View', mode: 'view', icon: Eye },
  { label: 'Edit', mode: 'edit', icon: Pencil },
  { label: 'Delete', mode: 'delete', icon: Trash2 },
]

export default function ProjectTable({ items, onOpen }) {
  const admin = useAdmin()
  const columns = [
    {
      key: 'projectName', label: 'Project Name',
      render: project => (
        <div className="project-name">
          <span><FolderClosed size={18} aria-hidden="true" /></span>
          {project.projectName}
        </div>
      ),
    },
    { key: 'status', label: 'Status', render: project => <StatusBadge value={project.status} /> },
    ...['startDate', 'endDate'].map(key => {
      const label = key === 'startDate' ? 'Start Date' : 'End Date'
      return {
        key, label, render: project => (
          <>
            <span className="date-label">{label}</span>
            <time dateTime={project[key]}>{displayDate(project[key])}</time>
          </>
        ),
      }
    }),
    {
      key: 'actions', label: 'Actions',
      render: project => (
        <div className="project-actions">
          {actions.filter(action => admin || action.mode === 'view').map(({ label, mode, icon: Icon }) => (
            <button type="button" key={mode} className={'project-' + mode}
              title={label} aria-label={label + ' ' + project.projectName} onClick={() => onOpen(mode, project)}>
              <Icon size={17} aria-hidden="true" /><span>{label}</span>
            </button>
          ))}
        </div>
      ),
    },
  ]

  return (
    <div className="project-table">
      <DataTable caption="Projects" columns={columns} rows={items} rowKey="projectId" />
    </div>
  )
}
