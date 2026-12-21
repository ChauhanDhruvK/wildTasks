import { Link } from 'react-router-dom'
import Card from '../ui/Card'
import DataTable from '../ui/DataTable'
import StatusBadge from '../ui/StatusBadge'
import { displayDate } from '../projects/projectFields'
import { Progress } from './Charts'

const totals = [{ key: 'total', label: 'Tasks' }, { key: 'completed', label: 'Completed' }, { key: 'pending', label: 'Pending' }]
const projectColumns = [
  { key: 'projectName', label: 'Project' },
  { key: 'status', label: 'Status', render: row => <StatusBadge value={row.status} /> },
  ...totals,
  { key: 'averageCompletion', label: 'Average completion', render: row => <Progress value={row.averageCompletion} /> },
  { key: 'startDate', label: 'Start date', render: row => displayDate(row.startDate) },
  { key: 'endDate', label: 'End date', render: row => displayDate(row.endDate) },
]
const userColumns = [
  { key: 'email', label: 'User' },
  { key: 'type', label: 'Type', render: row => <StatusBadge value={row.type} /> },
  ...totals,
  { key: 'overdue', label: 'Overdue' },
]

export function ProjectTable({ projects }) {
  return <Card className="dash-panel dash-table">
    <h2>Project progress</h2>
    <p>Stored project status and dates alongside average progress of matching tasks.</p>
    <DataTable caption="Project progress" columns={projectColumns} rowKey="projectId" rows={projects.progress} emptyTitle="No projects" />
  </Card>
}

export function Workload({ users }) {
  return <Card className="dash-panel dash-table">
    <h2>User workload</h2>
    <p>Each matching task counts once for each assignee. Assignment counts do not measure productivity.</p>
    <p>All users · {users.admins} admin · {users.regular} regular · {users.withTasks} with tasks · {users.withoutTasks} without tasks</p>
    <DataTable caption="User workload" columns={userColumns} rowKey="userId" rows={users.workload} emptyTitle="No users" />
  </Card>
}

export function DeadlineList({ rows, overdue = false }) {
  const title = overdue ? 'Overdue tasks' : 'Upcoming tasks'
  return <Card as="section" aria-label={title} className="dash-panel">
    <div className="dash-row"><h2>{title}</h2><Link to="/tasks">All tasks →</Link></div>
    <p>{overdue ? 'Up to five longest overdue' : 'Up to five due in the next 7 days'}</p>
    {!rows.length && <p className="pt-4">No {title.toLowerCase()}</p>}
    <ul>{rows.map((row, i) => <li className="dash-deadline" key={i}>
      <div><strong>{row.taskName}</strong><p>{row.projectName ?? 'Project unavailable'}</p></div>
      <div><strong className={overdue ? 'text-red-700' : 'text-forest'}>{row.days} day{row.days !== 1 && 's'} {overdue ? 'overdue' : 'left'}</strong>
        <p>{displayDate(row.endDate)}</p></div>
      <div className="col-span-full flex flex-wrap items-center gap-2"><StatusBadge value={row.taskStatus} />{row.progress}%</div>
    </li>)}</ul>
  </Card>
}
