import { apiUrl } from '../config/env'

export class ApiError extends Error {
  constructor(code, message, status = 0, errors = []) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.errors = errors
  }
}

const messages = {
  LOGIN_LIMIT: 'Too many sign-in attempts. Wait a minute and try again.',
  AUTH_REQUIRED: 'Sign in again.',
  FORBIDDEN: 'You do not have permission for this action.',
  IDENTITY_REJECTED: 'Sign-in could not be verified. Restart sign-in.',
  ACCOUNT_DENIED: 'Sign-in unavailable for this account. Contact an administrator.',
  AUTH_UNAVAILABLE: 'Authentication needs local configuration.',
  LAST_ADMIN: 'Keep another active administrator who has signed in before making this change.',
  IDENTITY_LOCKED: 'A linked Google email cannot be changed.',
  USER_HAS_LOGS: 'This user owns field logs. Deactivate the account instead.',
  LOG_NOT_FOUND: 'This field log no longer exists. Refresh the field log list.',
  VALIDATION_ERROR: 'Check the highlighted fields.',
  TASK_NOT_FOUND: 'This task no longer exists. Refresh the task list.',
  TASK_DATE_OUTSIDE_PROJECT: 'The task dates must fall within the selected project dates.',
  TASK_PROGRESS_CONFLICT: 'The task status and completion percentage do not agree.',
  ASSIGNED_USER_NOT_FOUND: 'One or more assigned users are no longer available.',
  USER_NOT_FOUND: 'This user no longer exists. Refresh the user list.',
  DUPLICATE_EMAIL: 'This email address is already in use.',
  USER_ASSIGNED_TO_TASKS: 'This user cannot be deleted because they are assigned to one or more tasks. Remove their task assignments before deleting the user.',
  PROJECT_NOT_FOUND: 'This project no longer exists. Refresh the project list.',
  PROJECT_HAS_TASKS: 'Cannot delete a project with associated tasks. Its tasks must be moved or removed first.',
  PROJECT_DATE_CONFLICT: 'Some tasks fall outside these dates. Choose dates that include all associated tasks.',
  DATABASE_UNAVAILABLE: 'The database is unavailable. Check the connection and try again.',
  DATABASE_READ_ONLY: 'The database is read-only.',
  PERMISSION_DENIED: 'Database access denied.',
  RATE_LIMIT_EXCEEDED: 'Request limit reached. Try again later.',
  SCHEMA_MISMATCH: 'The database structure needs attention.',
  AMBIGUOUS_WRITE_RESULT: 'Write outcome unknown. Verify the record before retrying.',
}

function responseError(status, body) {
  const code = typeof body?.code === 'string' && /^[A-Z][A-Z0-9_]{1,60}$/.test(body.code)
    ? body.code : 'HTTP_ERROR'
  // Only the application's field-level validation contract crosses this boundary.
  const errors = code === 'VALIDATION_ERROR' && status === 400 && Array.isArray(body.errors)
    ? body.errors.filter(item => typeof item?.field === 'string' && /^[\w.]{1,80}$/.test(item.field)
      && typeof item.message === 'string' && item.message.length <= 250
      && !/[\r\n]|stack trace|private.key|token|bearer |https?:|credential/i.test(item.message))
      .map(({ field, message }) => ({ field, message })) : []
  const fallback = status === 404 ? 'Resource not found.'
    : status >= 500 ? 'The service is unavailable.' : 'The request could not be completed.'
  return new ApiError(code, messages[code] ?? fallback, status, errors)
}

export function createApiClient({ baseUrl = apiUrl, timeout = 10000 } = {}) {
  async function request(method, path, { query, body, signal, timeout: duration = timeout } = {}) {
    let url
    try {
      url = new URL(baseUrl.replace(/\/+$/, '') + '/' + path.replace(/^\/+/, ''))
    } catch {
      throw new ApiError('INVALID_API_URL', 'Check the configured API address.')
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      throw new ApiError('INVALID_API_URL', 'Check the configured API address.')
    }
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value != null) url.searchParams.set(key, String(value))
    }

    const controller = new AbortController()
    const cancel = () => controller.abort()
    if (signal?.aborted) cancel()
    else signal?.addEventListener('abort', cancel, { once: true })
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      cancel()
    }, duration)

    try {
      controller.signal.throwIfAborted()
      const headers = { Accept: 'application/json' }
      if (method !== 'GET') headers['X-WildTasks'] = '1'
      if (body !== undefined) headers['Content-Type'] = 'application/json'
      const response = await fetch(url, {
        method, headers, signal: controller.signal, body: JSON.stringify(body),
        credentials: 'include', cache: 'no-store', redirect: 'error',
      })
      if (response.status === 401 && !path.startsWith('auth/') && !controller.signal.aborted) {
        window.dispatchEvent(new Event('wildtasks-expired'))
      }
      const remaining = Number(response.headers?.get('X-Session-Remaining'))
      if (response.ok && remaining > 0 && !controller.signal.aborted) {
        window.dispatchEvent(new CustomEvent('wildtasks-lifetime', { detail: remaining }))
      }
      const text = await response.text()
      controller.signal.throwIfAborted()
      let payload
      try {
        payload = JSON.parse(text)
      } catch {
        if (!response.ok) throw responseError(response.status)
        throw new ApiError('INVALID_RESPONSE', 'Unexpected response from the server.', response.status)
      }

      if (!response.ok || payload?.success === false) throw responseError(response.status, payload)
      if (payload?.success !== true || typeof payload.message !== 'string') {
        throw new ApiError('INVALID_RESPONSE', 'Unexpected response from the server.', response.status)
      }
      return payload
    } catch (error) {
      if (error instanceof ApiError) throw error
      if (timedOut) throw new ApiError('TIMEOUT', 'The request timed out.')
      if (controller.signal.aborted) throw new ApiError('CANCELLED', 'The request was cancelled.')
      throw new ApiError('NETWORK_ERROR', 'Unable to reach the server.')
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', cancel)
    }
  }

  // A mutation is sent once. Reconcile any uncertain outcome before another write.
  return {
    get: (path, options) => request('GET', path, options),
    post: (path, body, options) => request('POST', path, { ...options, body }),
    put: (path, body, options) => request('PUT', path, { ...options, body }),
    delete: (path, options) => request('DELETE', path, options),
  }
}

export default createApiClient()
