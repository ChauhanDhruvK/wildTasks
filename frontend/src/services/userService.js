import apiClient, { ApiError } from './apiClient'
import { confirmsDeletion, isPage } from './responseChecks'
import { userTypes } from '../config/statusConfig'

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
const path = id => 'users/' + encodeURIComponent(id)

function invalidResponse() {
  throw new ApiError('INVALID_RESPONSE', 'The server returned unexpected user data.')
}

function checkUser(record, expectedId) {
  if (typeof record?.userId !== 'string' || !uuid.test(record.userId)
    || (expectedId !== undefined && expectedId !== record.userId)
    || typeof record.email !== 'string' || typeof record.mobile !== 'string'
    || !userTypes.some(option => option.value === record.type)) invalidResponse()
  const { userId, email, mobile, type } = record
  return { userId, email, mobile, type, isActive: record.isActive === true, lastLoginAt: record.lastLoginAt }
}

export async function getAllUsers(query, options) {
  const { data } = await apiClient.get('users', { ...options, query })
  if (!isPage(data)) invalidResponse()
  return { items: data.items.map(item => checkUser(item)), pagination: data.pagination }
}

export async function getUserById(id, options) {
  const { data } = await apiClient.get(path(id), options)
  return checkUser(data, id)
}

export async function createUser(values, options) {
  const { data } = await apiClient.post('users', values, options)
  return checkUser(data)
}

export async function updateUser(id, changes, options) {
  const { data } = await apiClient.put(path(id), changes, options)
  return checkUser(data, id)
}

export async function deleteUser(id, options) {
  const { data } = await apiClient.delete(path(id), options)
  if (!confirmsDeletion(data, id)) invalidResponse()
  return data
}
