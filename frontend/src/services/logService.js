import apiClient, { ApiError } from './apiClient'
import { confirmsDeletion, isPage, isUuid } from './responseChecks'
import { limits, required, validPhoto } from '../components/logs/logFields'

const path = id => 'logs/' + encodeURIComponent(id)

function invalid() {
  throw new ApiError('INVALID_RESPONSE', 'The server returned unexpected field log data.')
}

function checkLog(log, id) {
  if (!isUuid(log?.id) || (id !== undefined && log.id !== id)) invalid()
  for (const [key, limit] of Object.entries(limits)) {
    if (typeof log[key] !== 'string' || log[key].trim().length > limit || (required.has(key) && !log[key].trim())) invalid()
  }
  if (log.photo.trim() && !validPhoto(log.photo.trim())) invalid()
  if (log.lat !== '' || log.long !== '') {
    if (!Number.isFinite(log.lat) || Math.abs(log.lat) > 90 || !Number.isFinite(log.long) || Math.abs(log.long) > 180) invalid()
  }
  return log
}

export async function getAllLogs(query, options) {
  const { data } = await apiClient.get('logs', { ...options, query })
  if (!isPage(data)) invalid()
  data.items.forEach(log => checkLog(log))
  return data
}

export async function getLogById(id, options) {
  const { data } = await apiClient.get(path(id), options)
  return checkLog(data, id)
}

export async function createLog(values, options) {
  const { data } = await apiClient.post('logs', values, options)
  return checkLog(data)
}

export async function updateLog(id, changes, options) {
  const { data } = await apiClient.put(path(id), changes, options)
  return checkLog(data, id)
}

export async function deleteLog(id, options) {
  const { data } = await apiClient.delete(path(id), options)
  if (!confirmsDeletion(data, id)) invalid()
  return data
}
