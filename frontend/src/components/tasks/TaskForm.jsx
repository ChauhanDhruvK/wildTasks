import { useEffect, useRef, useState } from 'react'
import { taskFrequencies, taskStatuses } from '../../config/statusConfig'
import Button from '../ui/Button'
import Input from '../ui/Input'
import Select from '../ui/Select'
import Textarea from '../ui/Textarea'
import ProjectSelector from './ProjectSelector'
import UserMultiSelect from './UserMultiSelect'
import { dateErrors, newTask, progressChange, taskInput } from './taskFields'

const progressKey = 'taskCompletedPercentage'

export default function TaskForm({ original, lookups, saving, blocked, failure, feedback, onSave, onCancel }) {
  const [values, setValues] = useState(original ?? newTask)
  const [errors, setErrors] = useState({})
  const form = useRef(null)
  const { projects, users } = lookups
  const project = projects.records.get(values.projectId)
  const { changes, errors: validation } = taskInput(values, original, projects.records, users.records)
  const unchanged = original && !Object.keys(changes).length
  const unavailable = projects.loading || projects.error || !projects.records.size
    || (values.userIds.length > 0 && (users.loading || users.error))
  const reopening = values.taskCompletedPercentage === '' && ['Hold', 'In progress'].includes(values.taskStatus)

  useEffect(() => { form.current.elements.namedItem('taskName').focus() }, [])

  function showErrors(next) {
    setErrors(next)
    const key = Object.keys(next)[0]
    const target = key === 'userIds' ? form.current.querySelector('.task-assignees button, .task-assignees input')
      : form.current.elements.namedItem(key)
    target?.focus()
  }

  useEffect(() => {
    if (!failure) return
    if (failure.code === 'VALIDATION_ERROR') {
      showErrors(Object.fromEntries(failure.errors.map(({ field, message }) => [field.split('.')[0], message])))
    } else if (failure.code === 'TASK_PROGRESS_CONFLICT') {
      showErrors({ [progressKey]: 'Review the status and percentage together.' })
    } else if (failure.code === 'TASK_DATE_OUTSIDE_PROJECT') {
      showErrors({ startDate: 'Check the latest project dates.' })
    } else if (failure.code === 'PROJECT_NOT_FOUND') {
      showErrors({ projectId: 'Select another project.' })
    } else if (failure.code === 'ASSIGNED_USER_NOT_FOUND') {
      showErrors({ userIds: 'Review the selected users before saving.' })
    }
  }, [failure])

  function change(key, value) {
    const patch = key === progressKey || key === 'taskStatus'
      ? progressChange(values, key, value) : { [key]: value }
    const next = { ...values, ...patch }
    const messages = { ...errors }
    for (const field of Object.keys(patch)) delete messages[field]
    if (['projectId', 'startDate', 'endDate'].includes(key)) {
      const dates = dateErrors(next, projects.records.get(next.projectId))
      for (const field of ['startDate', 'endDate']) {
        if (next[field]) messages[field] = dates[field]
      }
    }
    setValues(next)
    setErrors(messages)
  }

  function field(key) {
    return {
      name: key, value: values[key], required: key !== 'desc',
      error: errors[key] && <span role="alert">{errors[key]}</span>,
      onChange: event => change(key, event.target.value),
    }
  }

  function submit(event) {
    event.preventDefault()
    if (saving || blocked || unavailable || unchanged) return
    showErrors(validation)
    if (!Object.keys(validation).length) onSave(changes)
  }

  return (
    <form ref={form} noValidate autoComplete="off" onSubmit={submit}>
      <fieldset className="task-fields" disabled={saving || blocked}>
        <div className="task-pair">
          <Input label="Task Name" placeholder="Enter a task name" {...field('taskName')} />
          <Input label="Task Type" placeholder="e.g. Field survey" {...field('taskType')} />
        </div>
        <Textarea label="Description" rows={2} placeholder="Optional details" {...field('desc')} />
        <div className="task-schedule">
          <ProjectSelector directory={projects} value={values.projectId} error={field('projectId').error}
            onChange={value => change('projectId', value)} />
          <Input type="date" label="Start Date" min={project?.startDate} max={project?.endDate} {...field('startDate')} />
          <Input type="date" label="End Date" min={project?.startDate} max={project?.endDate} {...field('endDate')} />
        </div>
        <div className="task-trio">
          <Select label="Task Frequency" {...field('taskFreq')}>
            <option value="">Choose frequency</option>
            {taskFrequencies.map(value => <option key={value}>{value}</option>)}
          </Select>
          <Select label="Task Status" {...field('taskStatus')}>
            {taskStatuses.map(value => <option key={value}>{value}</option>)}
          </Select>
          <Input type="number" label="Completion Percentage" {...field(progressKey)}
            min={0} max={100} step={1} placeholder="0–99"
            hint={reopening ? 'Enter 0–99 to reopen this task.' : undefined} />
        </div>
        <UserMultiSelect directory={users} value={values.userIds} error={field('userIds').error}
          onChange={ids => change('userIds', ids)} />
      </fieldset>
      {feedback && <div className="mt-4">{feedback}</div>}
      <div className="task-dialog-actions">
        <Button variant="secondary" disabled={saving} onClick={onCancel}>{blocked ? 'Close' : 'Cancel'}</Button>
        <Button type="submit" loading={saving} disabled={blocked || unavailable || unchanged}>
          {original ? 'Save Changes' : 'Create Task'}
        </Button>
      </div>
    </form>
  )
}
