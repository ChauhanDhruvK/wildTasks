import { expect, it, vi } from 'vitest'
import { createApiClient } from '../src/services/apiClient'
import { checkHealth } from '../src/services/healthService'

const client = createApiClient({ baseUrl: 'http://127.0.0.1:5000/api/' })
const ok = { success: true, message: 'OK', data: { items: [] } }
const json = (data, status = 200) => new Response(JSON.stringify(data), { status })

it('preserves a success envelope and encodes query values including zero and false', async () => {
  fetch.mockResolvedValueOnce(json(ok))
  const query = { search: 'a & b/+?', page: 0, hasPhoto: false, unused: undefined, missing: null }
  await expect(client.get('/sample', { query })).resolves.toEqual(ok)
  const [url, options] = fetch.mock.calls[0]
  expect(url.pathname).toBe('/api/sample')
  expect(Object.fromEntries(url.searchParams)).toEqual({ search: 'a & b/+?', page: '0', hasPhoto: 'false' })
  expect(options.method).toBe('GET')
  expect(options.body).toBeUndefined()
})

it.each(['post', 'put', 'delete'])('sends %s once and never replays an ambiguous write', async method => {
  fetch.mockResolvedValueOnce(json({ success: false, code: 'AMBIGUOUS_WRITE_RESULT', message: 'provider diagnostic' }, 500))
  const args = method === 'delete' ? [] : [{ title: 'Test' }]
  const error = await client[method]('sample', ...args).catch(e => e)
  expect(error).toMatchObject({ code: 'AMBIGUOUS_WRITE_RESULT', status: 500 })
  expect(error.message).toContain('Verify')
  expect(error.message).not.toContain('provider')
  expect(fetch).toHaveBeenCalledTimes(1)
  const options = fetch.mock.calls[0][1]
  expect(options.method).toBe(method.toUpperCase())
  expect(options.body).toBe(JSON.stringify(args[0]))
  if (args.length) expect(options.headers['Content-Type']).toBe('application/json')
})

it('keeps safe validation field messages only', async () => {
  const detail = { field: 'name', message: 'Required' }
  fetch.mockResolvedValueOnce(json({
    success: false, code: 'VALIDATION_ERROR', message: 'Raw response',
    errors: [{ ...detail, stack: 'internal' }, null, { field: 'id', message: 'Stack trace' }],
  }, 400))
  const error = await client.post('sample', {}).catch(e => e)
  expect(error).toMatchObject({ code: 'VALIDATION_ERROR', status: 400 })
  expect(error.errors).toEqual([detail])
  expect(error.message).not.toContain('Raw response')
})

it.each([
  [200, '<html>private</html>', 'INVALID_RESPONSE'],
  [200, '{}', 'INVALID_RESPONSE'],
  [200, '{"success":true}', 'INVALID_RESPONSE'],
  [503, '<html>private</html>', 'HTTP_ERROR'],
  [403, '{"code":"PERMISSION_DENIED","message":"private"}', 'PERMISSION_DENIED'],
  [404, '{"success":false,"message":"private"}', 'HTTP_ERROR'],
])('normalizes HTTP %i %s without displaying provider text', async (status, body, code) => {
  fetch.mockResolvedValueOnce(new Response(body, { status }))
  const error = await client.get('sample').catch(e => e)
  expect(error).toMatchObject({ status, code })
  expect(error.message).not.toContain('private')
})

it('reports a safe network failure without retrying', async () => {
  fetch.mockRejectedValueOnce(new TypeError('Internal connection details'))
  await expect(client.put('sample', {})).rejects.toMatchObject({
    code: 'NETWORK_ERROR', message: 'Unable to reach the server.',
  })
  expect(fetch).toHaveBeenCalledTimes(1)
})

function waitForAbort(url, { signal }) {
  return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
}

it('aborts stalled requests at the configured timeout', async () => {
  vi.useFakeTimers()
  fetch.mockImplementationOnce(waitForAbort)
  const check = expect(client.get('sample', { timeout: 75 })).rejects.toMatchObject({ code: 'TIMEOUT' })
  await vi.advanceTimersByTimeAsync(75)
  await check
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true)
})

it('distinguishes explicit cancellation and avoids sending a pre-cancelled request', async () => {
  const controller = new AbortController()
  fetch.mockImplementationOnce(waitForAbort)
  const options = { signal: controller.signal }
  const pending = client.get('sample', options)
  controller.abort()
  await expect(pending).rejects.toMatchObject({ code: 'CANCELLED' })
  await expect(client.get('sample', options)).rejects.toMatchObject({ code: 'CANCELLED' })
  expect(fetch).toHaveBeenCalledTimes(1)
})

it.each([
  [{ connected: true, schemaValid: true }, 'connected'],
  [{ connected: true, schemaValid: false }, 'degraded'],
  [{ connected: false, schemaValid: true }, 'degraded'],
  [undefined, 'degraded'],
])('requires both database health flags for %j', async (data, state) => {
  fetch.mockResolvedValueOnce(json({ success: true, message: 'wildTasks backend is running' }))
    .mockResolvedValueOnce(json({ ...ok, data }))
  await expect(checkHealth(undefined, client)).resolves.toMatchObject({ state })
  expect(fetch.mock.calls.map(([url]) => url.pathname)).toEqual(['/api/health', '/api/health/database'])
})

it('does not call database health after a malformed backend response', async () => {
  fetch.mockResolvedValueOnce(new Response('oops'))
  await expect(checkHealth(undefined, client)).resolves.toEqual({ state: 'offline', reason: 'INVALID_RESPONSE' })
  expect(fetch).toHaveBeenCalledTimes(1)
})

it.each(['bad address', 'file:///service'])('rejects a misconfigured API address without a request', async baseUrl => {
  const api = createApiClient({ baseUrl })
  await expect(api.get('health')).rejects.toMatchObject({ code: 'INVALID_API_URL' })
  expect(fetch).not.toHaveBeenCalled()
})
