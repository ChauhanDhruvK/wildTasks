import apiClient, { ApiError } from './apiClient'
import { confirmsDeletion, isPage } from './responseChecks'

const path = id => 'projects/' + encodeURIComponent(id)

function invalidResponse() {
  throw new ApiError('INVALID_RESPONSE', 'The server returned unexpected project data.')
}

function checkProject(record, expectedId) {
  if (!record?.projectId || typeof record.projectId !== 'string'
    || (expectedId !== undefined && record.projectId !== expectedId)
    || !['projectName', 'status', 'startDate', 'endDate'].every(key => typeof record[key] === 'string')) {
    invalidResponse()
  }
  return record
}

export async function getAllProjects(query, options) {
  const { data } = await apiClient.get('projects', { ...options, query })
  if (!isPage(data)) invalidResponse()
  data.items.forEach(item => checkProject(item))
  return data
}

export async function getProjectById(id, options) {
  const { data } = await apiClient.get(path(id), options)
  return checkProject(data, id)
}

export async function createProject(values, options) {
  const { data } = await apiClient.post('projects', values, options)
  return checkProject(data)
}

export async function updateProject(id, changes, options) {
  const { data } = await apiClient.put(path(id), changes, options)
  return checkProject(data, id)
}

export async function deleteProject(id, options) {
  const { data } = await apiClient.delete(path(id), options)
  if (!confirmsDeletion(data, id)) invalidResponse()
  return data
}
