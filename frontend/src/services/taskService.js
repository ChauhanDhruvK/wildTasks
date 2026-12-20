import apiClient, { ApiError } from './apiClient'
import { confirmsDeletion, isPage, isUuid } from './responseChecks'
import { taskFrequencies, taskStatuses } from '../config/statusConfig'

const path = id => 'tasks/' + encodeURIComponent(id)

function invalid() {
  throw new ApiError('INVALID_RESPONSE', 'The server returned unexpected task data.')
}

function checkTask(task, id) {
  if (!isUuid(task?.taskId) || (id !== undefined && task.taskId !== id) || !isUuid(task.projectId)
    || !['taskName', 'desc', 'taskType', 'startDate', 'endDate'].every(key => typeof task[key] === 'string')
    || !taskFrequencies.includes(task.taskFreq) || !taskStatuses.includes(task.taskStatus)
    || !Array.isArray(task.userIds) || task.userIds.length > 100 || !task.userIds.every(isUuid)
    || new Set(task.userIds.map(value => value.toLowerCase())).size !== task.userIds.length
    || !Number.isInteger(task.taskCompletedPercentage)
    || task.taskCompletedPercentage < 0 || task.taskCompletedPercentage > 100) invalid()
  return task
}

export async function getAllTasks(query, options) {
  const { data } = await apiClient.get('tasks', { ...options, query })
  if (!isPage(data)) invalid()
  data.items.forEach(task => checkTask(task))
  return data
}

export async function getTaskById(id, options) {
  const { data } = await apiClient.get(path(id), options)
  return checkTask(data, id)
}

export async function createTask(values, options) {
  const { data } = await apiClient.post('tasks', values, options)
  return checkTask(data)
}

export async function updateTask(id, changes, options) {
  const { data } = await apiClient.put(path(id), changes, options)
  return checkTask(data, id)
}

export async function deleteTask(id, options) {
  const { data } = await apiClient.delete(path(id), options)
  if (!confirmsDeletion(data, id)) invalid()
  return data
}
