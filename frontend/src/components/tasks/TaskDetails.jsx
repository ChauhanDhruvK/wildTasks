import { Pencil } from 'lucide-react'
import Button from '../ui/Button'
import StatusBadge from '../ui/StatusBadge'
import { displayDate } from '../projects/projectFields'
import { userLabel } from './UserMultiSelect'
import TaskProgress from './TaskProgress'

export default function TaskDetails({ task, lookups, onClose, onEdit }) {
  const { projects, users } = lookups
  const project = projects.records.get(task.projectId)
  const missing = !project || task.userIds.some(id => !users.records.has(id))
  return (
    <>
      <dl className="task-details">
        <div className="col-span-full">
          <dt>Task Name</dt><dd className="text-lg font-bold">{task.taskName}</dd>
        </div>
        <div className="col-span-full"><dt>Description</dt><dd className="whitespace-pre-wrap">{task.desc || 'No description'}</dd></div>
        <div><dt>Project</dt><dd>{projects.label(task.projectId)}</dd></div>
        <div><dt>Task Type</dt><dd>{task.taskType}</dd></div>
        <div><dt>Start Date</dt><dd>{displayDate(task.startDate)}</dd></div>
        <div><dt>End Date</dt><dd>{displayDate(task.endDate)}</dd></div>
        <div><dt>Task Status</dt><dd><StatusBadge value={task.taskStatus} /></dd></div>
        <div><dt>Completion Percentage</dt><dd><TaskProgress value={task.taskCompletedPercentage} /></dd></div>
        <div><dt>Task Frequency</dt><dd>{task.taskFreq}</dd></div>
        <div><dt>Assigned Users</dt><dd>
          {task.userIds.length ? task.userIds.map(id => <div key={id}>{userLabel(users.records.get(id), id)}</div>) : 'Unassigned'}
        </dd></div>
        <div className="col-span-full"><dt>Task ID</dt><dd className="select-all font-mono text-[13px]">{task.taskId}</dd></div>
      </dl>
      {(projects.loading || users.loading) ? <p role="status">Loading related records…</p> : missing && (
        <Button className="mt-3" variant="secondary" onClick={lookups.refresh}>Retry related records</Button>
      )}
      <div className="task-dialog-actions">
        <Button variant="secondary" onClick={onClose}>Close</Button>
        <Button onClick={onEdit}><Pencil size={16} aria-hidden="true" />Edit</Button>
      </div>
    </>
  )
}
