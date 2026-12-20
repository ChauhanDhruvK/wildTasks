import apiClient, { ApiError } from './apiClient'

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
  const page = data?.pagination
  if (!Array.isArray(data?.items) || !page
    || ![page.page, page.limit, page.totalItems, page.totalPages].every(Number.isSafeInteger)
    || page.page < 1 || page.limit < 1 || page.totalItems < 0
    || page.totalPages !== Math.ceil(page.totalItems / page.limit)) invalidResponse()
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
  if (data?.id !== id || data.deleted !== true) invalidResponse()
  return data
}
