import { taskFrequencies, taskStatuses } from '../../config/statusConfig'
import { isUuid } from '../../services/responseChecks'
import { calendarDate } from '../projects/projectFields'

export const newTask = {
  taskName: '', desc: '', taskType: '', projectId: '', userIds: [], startDate: '', endDate: '',
  taskFreq: '', taskStatus: 'Yet to start', taskCompletedPercentage: 0,
}

export function validPercent(value) {
  return /^\d+$/.test(String(value)) && Number(value) <= 100
}

// Keep an empty input distinct from zero, especially when reopening a completed task.
export function progressChange(current, field, value) {
  if (field === 'taskStatus') {
    let percent = current.taskCompletedPercentage
    if (value === 'Completed') percent = 100
    else if (value === 'Yet to start') percent = 0
    else if (Number(percent) === 100) percent = ''
    return { taskStatus: value, taskCompletedPercentage: percent }
  }
  let status = current.taskStatus
  if (validPercent(value)) {
    const percent = Number(value)
    if (percent === 100) status = 'Completed'
    else if (status === 'Yet to start' || status === 'Completed') {
      status = percent === 0 ? 'Yet to start' : 'In progress'
    }
  }
  return { taskStatus: status, taskCompletedPercentage: value }
}

export function dateErrors({ startDate, endDate }, project) {
  const errors = {}
  if (!calendarDate(startDate)) errors.startDate = 'Enter a valid start date.'
  if (!calendarDate(endDate)) errors.endDate = 'Enter a valid end date.'
  if (!errors.startDate && !errors.endDate && endDate < startDate) {
    errors.endDate = 'End date must be on or after the start date.'
  }
  if (project) {
    for (const [key, date] of Object.entries({ startDate, endDate })) {
      if (!errors[key] && (date < project.startDate || date > project.endDate)) {
        errors[key] = 'Choose a date within the selected project range.'
      }
    }
  }
  return errors
}

function sameUsers(before, after) {
  return before.length === after.length && after.every(id => before.includes(id))
}

export function taskInput(values, original, projects, users) {
  const writable = Object.fromEntries(Object.keys(newTask).map(key => [key, values[key]]))
  for (const key of ['taskName', 'desc', 'taskType', 'taskFreq', 'taskStatus']) writable[key] = writable[key].trim()
  const { taskName, desc, taskType, projectId, userIds, taskFreq, taskStatus } = writable
  const errors = {}
  if (!taskName) errors.taskName = 'Enter a task name.'
  else if (taskName.length > 150) errors.taskName = 'Use at most 150 characters.'
  if (desc.length > 2000) errors.desc = 'Use at most 2,000 characters.'
  if (!taskType) errors.taskType = 'Enter a task type.'
  else if (taskType.length > 100) errors.taskType = 'Use at most 100 characters.'
  const project = projects.get(projectId)
  if (!projectId) errors.projectId = 'Choose a project.'
  else if (!isUuid(projectId) || !project) errors.projectId = 'Choose an available project.'
  else if (!calendarDate(project.startDate) || !calendarDate(project.endDate) || project.endDate < project.startDate) {
    errors.projectId = 'This project has an invalid date range.'
  }
  Object.assign(errors, dateErrors(values, project))
  if (!taskFrequencies.includes(taskFreq)) errors.taskFreq = 'Choose a frequency.'
  if (!taskStatuses.includes(taskStatus)) errors.taskStatus = 'Choose a task status.'
  const percent = Number(values.taskCompletedPercentage)
  writable.taskCompletedPercentage = percent
  if (!validPercent(values.taskCompletedPercentage)) {
    errors.taskCompletedPercentage = 'Enter a whole percentage from 0 to 100.'
  } else if ((taskStatus === 'Completed' && percent !== 100)
    || (taskStatus === 'Yet to start' && percent !== 0)
    || (['Hold', 'In progress'].includes(taskStatus) && percent === 100)) {
    errors.taskCompletedPercentage = 'Use 0 for Yet to start, 100 for Completed or 0–99 for Hold and In progress.'
  }
  if (userIds.length > 100) errors.userIds = 'Assign at most 100 users.'
  else if (new Set(userIds.map(id => id.toLowerCase())).size !== userIds.length) errors.userIds = 'Assign each user only once.'
  else if (userIds.some(id => !isUuid(id) || !users.has(id))) {
    errors.userIds = 'One or more assigned users are unavailable. Refresh or remove them explicitly.'
  }

  const changes = {}
  for (const [key, value] of Object.entries(writable)) {
    // Leave untouched legacy text alone even if normalizing it would remove whitespace.
    if (original && (values[key] === original[key] || value === original[key])) continue
    if (original && key === 'userIds' && sameUsers(original.userIds, value)) continue
    changes[key] = value
  }
  return { errors, changes }
}
