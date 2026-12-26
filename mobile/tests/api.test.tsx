import { fireEvent, render, screen } from '@testing-library/react-native';
import { createClient } from '../src/api/client';
import { checkHealth } from '../src/api/health';
import { readEnvironment } from '../src/config/environment';
import { ConnectionProvider, ConnectionStatus } from '../src/components/ConnectionStatus';

const base = 'https://stage.example.org/api';
const request = createClient(readEnvironment('staging', base + '/'));
const decode = (value: unknown) => value;
const reply = (status: number, body: unknown) => ({
  status, ok: status >= 200 && status < 300,
  text: async () => typeof body === 'string' ? body : JSON.stringify(body),
}) as Response;
const healthy = () => reply(200, { success: true, message: 'wildTasks backend is running' });

function mockFetch() {
  return jest.spyOn(global, 'fetch').mockRejectedValue(new TypeError('private diagnostic'));
}
beforeEach(() => {
  process.env.EXPO_PUBLIC_API_URL = base;
  jest.spyOn(console, 'debug').mockImplementation(() => {});
});
afterEach(() => {
  delete process.env.EXPO_PUBLIC_API_URL;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('blocks duplicate prefixes, placeholders, absolute URLs and traversal', async () => {
  const mock = mockFetch();
  for (const url of [base + '/api', 'https://YOUR_STAGING_BACKEND/api']) {
    expect(() => readEnvironment('staging', url)).toThrow();
  }
  for (const path of ['api/health', '/api/health', '../health', base, '//example.org']) {
    await expect(request('GET', path, decode)).rejects.toMatchObject({ kind: 'CONFIG' });
  }
  expect(mock).not.toHaveBeenCalled();
});

it('normalizes the base, encodes query values, omits credentials and decodes data', async () => {
  const mock = mockFetch().mockResolvedValueOnce(reply(200, { success: true, message: 'OK', data: 0 }));
  const result = await request('GET', 'example', decode, { query: { q: 'a+b', flag: false } });
  expect(result.data).toBe(0);
  expect(mock).toHaveBeenCalledWith(base + '/example?q=a%2Bb&flag=false',
    expect.objectContaining({ credentials: 'omit', redirect: 'error', headers: { Accept: 'application/json' } }));
});

it.each(['POST', 'PATCH', 'PUT', 'DELETE'] as const)('serializes %s and never replays an uncertain write', async method => {
  const mock = mockFetch();
  await expect(request(method, 'example', decode, { body: { n: 0 } })).rejects.toMatchObject({ kind: 'UNCERTAIN' });
  expect(mock).toHaveBeenCalledTimes(1);
  expect(mock.mock.calls[0]?.[1]).toMatchObject({ method, body: '{"n":0}' });
});

it.each([
  [400, 'BAD_REQUEST'], [401, 'UNAUTHORIZED'], [403, 'FORBIDDEN'], [404, 'NOT_FOUND'],
  [409, 'CONFLICT'], [422, 'VALIDATION'], [429, 'LIMITED'], [500, 'SERVER'],
] as const)('maps %i without disclosing diagnostics or retrying', async (status, kind) => {
  const mock = mockFetch().mockResolvedValue(reply(status, { message: 'sensitive' }));
  await expect(request('GET', 'health', decode)).rejects.toMatchObject({ kind, status, message: expect.not.stringContaining('sensitive') });
  expect(mock).toHaveBeenCalledTimes(1);
  expect(JSON.stringify((console.debug as jest.Mock).mock.calls)).not.toContain('sensitive');
});

it('keeps safe field names only and respects provider limits', async () => {
  const mock = mockFetch().mockResolvedValueOnce(reply(400, { code: 'VALIDATION_ERROR',
    errors: [{ field: 'email', message: 'private' }, { field: 'bad@value' }] }))
    .mockResolvedValueOnce(reply(503, { code: 'RATE_LIMIT_EXCEEDED' }));
  await expect(request('POST', 'example', decode)).rejects.toMatchObject({ kind: 'VALIDATION', fields: ['email'] });
  await expect(checkHealth(new AbortController().signal)).resolves.toBe('limited');
  expect(mock).toHaveBeenCalledTimes(2);
});

it.each(['<html>', '{}', 'null'])('rejects malformed success %s', async body => {
  mockFetch().mockResolvedValue(reply(200, body));
  await expect(request('GET', 'health', decode)).rejects.toMatchObject({ kind: 'INVALID' });
});

it('retries one transient read, then recognizes backend liveness only', async () => {
  const mock = mockFetch().mockResolvedValueOnce(reply(503, 'down')).mockResolvedValueOnce(healthy());
  expect(await checkHealth(new AbortController().signal)).toBe('connected');
  expect(mock.mock.calls.map(([url]) => url)).toEqual([base + '/health', base + '/health']);
});

it('distinguishes transport uncertainty from server failure and stops after two attempts', async () => {
  const mock = mockFetch();
  expect(await checkHealth(new AbortController().signal)).toBe('unreachable');
  expect(mock).toHaveBeenCalledTimes(2);
  mock.mockResolvedValue(reply(503, 'down'));
  expect(await checkHealth(new AbortController().signal)).toBe('unavailable');
  expect(mock).toHaveBeenCalledTimes(4);
});

function hanging() {
  return mockFetch().mockImplementation((_, options) => new Promise((_, reject) => {
    options?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
  }));
}

it('aborts slow reads at each timeout and never retries timed-out writes', async () => {
  jest.useFakeTimers();
  const mock = hanging();
  for (const method of ['GET', 'POST'] as const) {
    const result = expect(request(method, 'example', decode, { timeoutMs: 100 })).rejects
      .toMatchObject({ kind: method === 'GET' ? 'TIMEOUT' : 'UNCERTAIN' });
    await jest.advanceTimersByTimeAsync(600);
    await result;
  }
  expect(mock).toHaveBeenCalledTimes(3);
});

it('cancels a pending read and blocks pre-cancelled calls', async () => {
  const mock = hanging();
  const controller = new AbortController();
  const read = () => request('GET', 'health', decode, { signal: controller.signal });
  const active = read();
  controller.abort();
  for (const result of [active, read()]) await expect(result).rejects.toMatchObject({ kind: 'CANCELLED' });
  expect(mock).toHaveBeenCalledTimes(1);
});

const component = <ConnectionProvider><ConnectionStatus /></ConnectionProvider>;
it('displays missing configuration without any fetch', async () => {
  delete process.env.EXPO_PUBLIC_API_URL;
  const mock = mockFetch();
  await render(component);
  expect(screen.getByText(/Not configured/)).toBeTruthy();
  expect(mock).not.toHaveBeenCalled();
});

it('recovers manually and ignores a different success envelope', async () => {
  const mock = mockFetch().mockResolvedValueOnce(reply(200, { success: true, message: 'different' }))
    .mockResolvedValueOnce(healthy());
  await render(component);
  expect(await screen.findByText(/Backend unavailable/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText(/Backend connected/)).toBeTruthy();
  expect(mock).toHaveBeenCalledTimes(2);
});

it('shows checking and cancels the probe on unmount', async () => {
  const mock = hanging();
  const view = await render(component);
  expect(screen.getByText(/Checking connection/)).toBeTruthy();
  await view.unmount();
  expect(mock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
});

it('skips retries for configuration failures', async () => {
  const mock = mockFetch().mockResolvedValue(reply(503, { code: 'AUTH_UNAVAILABLE' }));
  expect(await checkHealth(new AbortController().signal)).toBe('unavailable');
  expect(mock).toHaveBeenCalledTimes(1);
});

it('reports offline only on explicit platform evidence', async () => {
  const mock = mockFetch();
  const original = Object.getOwnPropertyDescriptor(navigator, 'onLine');
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
  try {
    expect(await checkHealth(new AbortController().signal)).toBe('offline');
    expect(mock).not.toHaveBeenCalled();
  } finally {
    if (original) Object.defineProperty(navigator, 'onLine', original);
    else Reflect.deleteProperty(navigator, 'onLine');
  }
});

it('picks up a development URL after a missing setting and probes exactly one /api/health', async () => {
  delete process.env.EXPO_PUBLIC_API_URL;
  const mock = mockFetch().mockResolvedValue(healthy());
  const ui = () => <ConnectionProvider><ConnectionStatus /></ConnectionProvider>;
  const view = await render(ui());
  expect(screen.getByText(/Set EXPO_PUBLIC_API_URL/)).toBeTruthy();
  expect(mock).not.toHaveBeenCalled();
  process.env.EXPO_PUBLIC_API_URL = 'http://10.50.20.30:5000/api/';
  await view.rerender(ui());
  expect(await screen.findByText('Mobile preview · development · Backend connected')).toBeTruthy();
  expect(mock).toHaveBeenCalledTimes(1);
  expect(mock.mock.calls[0]?.[0]).toBe('http://10.50.20.30:5000/api/health');
  delete process.env.EXPO_PUBLIC_API_URL;
  await view.rerender(ui());
  expect(screen.getByText(/Not configured/)).toBeTruthy();
});

it.each([
  ['http://YOUR_LOCAL_IP:5000/api', /Replace YOUR_LOCAL_IP/],
  ['http://10.50.20.30:5000/api/api', /Invalid API configuration/],
] as const)('explains a configuration issue before fetching %s', async (url, message) => {
  process.env.EXPO_PUBLIC_API_URL = url;
  const mock = mockFetch();
  await render(component);
  expect(screen.getByText(message)).toBeTruthy();
  expect(mock).not.toHaveBeenCalled();
});

it('keeps a configured LAN endpoint available for Retry after an HTTP error', async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://10.50.20.30:5000/api';
  const mock = mockFetch().mockResolvedValueOnce(reply(500, 'down')).mockResolvedValueOnce(healthy());
  await render(component);
  expect(await screen.findByText(/Backend unavailable/)).toBeTruthy();
  expect(screen.queryByText(/Not configured/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('Mobile preview · development · Backend connected')).toBeTruthy();
  expect(mock).toHaveBeenCalledTimes(2);
});
