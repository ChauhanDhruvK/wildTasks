import { useAdmin } from '../../context/AuthContext'
import { Eye, Pencil, Trash2, Users } from 'lucide-react'
import DataTable from '../ui/DataTable'
import StatusBadge from '../ui/StatusBadge'
import { displayDate } from '../projects/projectFields'
import TaskProgress from './TaskProgress'

const actions = [
  { label: 'View', mode: 'view', icon: Eye },
  { label: 'Edit', mode: 'edit', icon: Pencil },
  { label: 'Delete', mode: 'delete', icon: Trash2 },
]

function Assignments({ ids, users }) {
  if (!ids.length) return <span className="text-muted">Unassigned</span>
  const missing = ids.filter(id => !users.records.has(id)).length
  return (
    <div>
      <span className="inline-flex items-center gap-1.5">
        <Users size={15} aria-hidden="true" />{ids.length} {ids.length === 1 ? 'user' : 'users'}
      </span>
      {missing > 0 && !users.loading && <span className="block text-xs text-amber-800">{missing} unavailable</span>}
    </div>
  )
}

export default function TaskTable({ items, lookups, onOpen }) {
  const admin = useAdmin()
  const { projects, users } = lookups
  const columns = [
    { key: 'taskName', label: 'Task Name', render: task => (
      <div><strong>{task.taskName}</strong><span className="mt-0.5 block text-xs text-muted">{task.taskType}</span></div>
    ) },
    { key: 'projectId', label: 'Project', render: task => (
      projects.loading && !projects.records.size ? 'Loading…' : projects.label(task.projectId)
    ) },
    { key: 'userIds', label: 'Assigned Users', render: task => admin ? <Assignments ids={task.userIds} users={users} /> : 'Assigned to me' },
    { key: 'taskStatus', label: 'Status', render: task => <StatusBadge value={task.taskStatus} /> },
    { key: 'taskCompletedPercentage', label: 'Progress', render: task => <TaskProgress value={task.taskCompletedPercentage} /> },
    { key: 'taskFreq', label: 'Frequency', render: task => task.taskFreq },
    ...['startDate', 'endDate'].map(key => ({
      key, label: key === 'startDate' ? 'Start Date' : 'End Date',
      render: task => <time dateTime={task[key]}>{displayDate(task[key])}</time>,
    })),
    { key: 'actions', label: 'Actions', render: task => (
      <div className="task-actions">
        {actions.filter(action => admin || action.mode !== 'delete').map(({ label, mode, icon: Icon }) => (
          <button type="button" key={mode} title={label} aria-label={label + ' ' + task.taskName}
            onClick={() => onOpen(mode, task)}><Icon size={16} aria-hidden="true" /><span>{label}</span></button>
        ))}
      </div>
    ) },
  ]
  const responsive = columns.map(({ key, label, render }) => ({
    key, label, render: task => (
      <>
        {!['taskName', 'taskStatus', 'actions'].includes(key) && <span aria-hidden="true" className="task-caption">{label}</span>}
        {render(task)}
      </>
    ),
  }))

  return (
    <div className="task-table">
      <DataTable caption="Tasks" columns={responsive} rows={items} rowKey="taskId" />
    </div>
  )
}
