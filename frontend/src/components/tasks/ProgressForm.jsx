import { useState } from 'react'
import { taskStatuses } from '../../config/statusConfig'
import { progressChange, validPercent } from './taskFields'
import Button from '../ui/Button'
import Input from '../ui/Input'
import Select from '../ui/Select'

export default function ProgressForm({ original, saving, blocked, feedback, onSave, onCancel }) {
  const [values, set] = useState(original)
  const { taskStatus, taskCompletedPercentage } = values
  function change(event) {
    set(progressChange(values, event.target.name, event.target.value))
  }
  const unchanged = original.taskStatus === taskStatus && original.taskCompletedPercentage === Number(taskCompletedPercentage)
  const valid = validPercent(taskCompletedPercentage)
  return <form onSubmit={event => {
    event.preventDefault()
    if (valid && !unchanged && !blocked && !saving) onSave({ taskStatus, taskCompletedPercentage: Number(taskCompletedPercentage) })
  }}>
    <fieldset className="grid gap-4" disabled={saving || blocked}>
      <strong className="wrap-anywhere">{original.taskName}</strong>
      <p className="text-sm text-muted">Progress is shared with everyone assigned to this task.</p>
      <Select label="Task Status" name="taskStatus" value={taskStatus} onChange={change}>
        {taskStatuses.map(status => <option key={status}>{status}</option>)}
      </Select>
      <Input label="Completion Percentage" name="taskCompletedPercentage" value={taskCompletedPercentage}
        type="number" required min="0" max="100" onChange={change} error={!valid && 'Use a whole number from 0 to 100.'} />
    </fieldset>
    {feedback}
    <div className="task-dialog-actions">
      <Button variant="secondary" onClick={onCancel} disabled={saving}>Cancel</Button>
      <Button type="submit" loading={saving} disabled={!valid || blocked || unchanged}>Save Progress</Button>
    </div>
  </form>
}
