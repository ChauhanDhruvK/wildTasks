import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import * as Secure from 'expo-secure-store';
import { authApi, type AuthApi } from '../src/api/auth';
import { ApiError } from '../src/api/errors';
import { deviceStorage, sessionManager } from '../src/auth/session';
import { validate } from '../src/features/auth/validation';

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA256' },
  digestStringAsync: async () => 'scope',
  getRandomBytesAsync: async () => new Uint8Array(32),
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: async () => ({ type: 'cancel' }) }));
jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1, getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(), deleteItemAsync: jest.fn(),
}));

const base = 'https://example.org/api';
const api = authApi({ environment: 'development', apiUrl: base });
const user = { userId: '11111111-1111-4111-8111-111111111111', email: 'member@example.org', mobile: '', type: 'user' as const };
const active = { user, accessToken: 'a'.repeat(43), refreshToken: 'r'.repeat(43), expiresIn: 600 };
const rotated = { ...active, refreshToken: 'b'.repeat(43) };
function fixture() {
  const publish = jest.fn();
  const storage = { read: jest.fn(async () => active.refreshToken), write: jest.fn(), clear: jest.fn() };
  const service = { refresh: jest.fn(async () => rotated), logout: jest.fn(), me: jest.fn(async () => user) };
  const manager = sessionManager(service as unknown as AuthApi, storage, publish);
  return { manager, storage, service, publish };
}

it('persists only the refresh value with device-only accessibility', async () => {
  await deviceStorage(base).write(active.refreshToken);
  expect(Secure.setItemAsync).toHaveBeenCalledWith('wildtasks.refresh.scope', active.refreshToken, { keychainAccessible: 1 });
});

it('clears earlier persistence for memory-only sign-in and revokes on logout', async () => {
  const { manager, service, storage, publish } = fixture();
  await manager.login(async () => active, false);
  expect(storage.clear).toHaveBeenCalled();
  expect(storage.write).not.toHaveBeenCalled();
  await manager.logout();
  expect(service.logout).toHaveBeenCalledWith(active.refreshToken);
  expect(publish).toHaveBeenLastCalledWith(null);
});

it('restores only after server rotation and serializes simultaneous renewals', async () => {
  const { manager, service, storage, publish } = fixture();
  await Promise.all([manager.renew(true), manager.renew(true)]);
  expect(service.refresh).toHaveBeenCalledTimes(1);
  expect(storage.write).toHaveBeenCalledWith(rotated.refreshToken);
  expect(publish).toHaveBeenCalledWith(rotated);
});

it.each(['NETWORK', 'UNAUTHORIZED'] as const)('fails closed during %s startup', async kind => {
  const { manager, service, storage, publish } = fixture();
  service.refresh.mockRejectedValueOnce(new ApiError(kind));
  await expect(manager.renew(true)).rejects.toMatchObject({ kind });
  expect(storage.clear).toHaveBeenCalled();
  expect(publish.mock.calls).toEqual([[null]]);
});

it('cannot republish after logout races with rotation', async () => {
  const { manager, publish } = fixture();
  await manager.login(async () => active, true);
  await Promise.all([manager.renew(), manager.logout()]);
  expect(publish).toHaveBeenLastCalledWith(null);
  expect(publish).not.toHaveBeenCalledWith(rotated);
});

it('rejects a different account during renewal', async () => {
  const { manager, service, publish } = fixture();
  await manager.login(async () => active, true);
  service.refresh.mockResolvedValueOnce({ ...rotated, user: { ...user, userId: 'different' } });
  await expect(manager.renew()).rejects.toMatchObject({ kind: 'UNAUTHORIZED' });
  expect(publish).toHaveBeenLastCalledWith(null);
});

it('renews on access expiry and closes on forbidden', async () => {
  const { manager, service, publish } = fixture();
  await manager.login(async () => active, true);
  service.me.mockRejectedValueOnce(new ApiError('UNAUTHORIZED')).mockRejectedValueOnce(new ApiError('FORBIDDEN'));
  await manager.recheck();
  expect(publish).toHaveBeenLastCalledWith(rotated);
  await expect(manager.recheck()).rejects.toMatchObject({ kind: 'FORBIDDEN' });
  expect(publish).toHaveBeenLastCalledWith(null);
});

it('requires strong matching passwords and acknowledgement during enrollment', () => {
  const fields = { email: user.email, name: 'Member', password: 'short', confirm: 'different' };
  expect(Object.keys(validate('register', fields, false, true))).toEqual(['password', 'confirm', 'terms']);
});

it('rejects even development HTTP for credentials', () => {
  expect(() => authApi({ environment: 'development', apiUrl: 'http://localhost:5000/api' })).toThrow(ApiError);
});

function response(data: unknown) {
  return { ok: true, status: 200, text: async () => JSON.stringify({ success: true, message: 'ok', data }) } as Response;
}
const original = global.fetch;
afterEach(() => {
  global.fetch = original;
  delete process.env.EXPO_PUBLIC_API_URL;
  delete process.env.EXPO_PUBLIC_MOBILE_AUTH;
});

it('cancels Google without exchanging a ticket', async () => {
  const state = 's'.repeat(43);
  global.fetch = jest.fn(async () => response({ state, url: 'https://accounts.google.com/?state=' + state }));
  await expect(api.google(true)).rejects.toMatchObject({ kind: 'CANCELLED' });
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

it('rejects invalid expiry and never retries a failed exchange', async () => {
  global.fetch = jest.fn(async () => response({ ...active, expiresIn: 0 }));
  await expect(api.refresh(active.refreshToken)).rejects.toMatchObject({ kind: 'UNCERTAIN' });
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

it('guards direct profile links, signs in, shows profile and exits on logout', async () => {
  process.env.EXPO_PUBLIC_API_URL = base;
  process.env.EXPO_PUBLIC_MOBILE_AUTH = 'enabled';
  global.fetch = jest.fn(async path => {
    if (String(path).endsWith('/health')) return response(undefined);
    if (String(path).endsWith('/login')) return response(active);
    if (String(path).endsWith('/logout')) return response(undefined);
    throw new Error('Unexpected URL');
  });
  await renderRouter('./app', { initialUrl: '/profile' });
  expect(await screen.findByText('Welcome back')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Email address'), user.email);
  await fireEvent.changeText(screen.getByLabelText('Password'), 'fictional input only');
  await fireEvent.press(screen.getByRole('button', { name: 'Login' }));
  expect(await screen.findByText('My dashboard')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Profile' }));
  expect(await screen.findByText(/member@example.org/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Logout' }));
  expect(await screen.findByText('Welcome back')).toBeTruthy();
  expect(screen.queryByText(/member@example.org/)).toBeNull();
}, 30000);

it('renews one time on expired reads and returns only the retried result', async () => {
  const { manager, service } = fixture();
  await manager.login(async () => active, false);
  const read = jest.fn().mockRejectedValueOnce(new ApiError('UNAUTHORIZED')).mockResolvedValueOnce('fresh');
  expect(await manager.bind()(true, read)).toBe('fresh');
  expect(service.refresh).toHaveBeenCalledTimes(1);
  expect(read).toHaveBeenCalledTimes(2);
});

it('never resubmits a write after expiry', async () => {
  const { manager } = fixture();
  await manager.login(async () => active, false);
  const write = jest.fn().mockRejectedValue(new ApiError('UNAUTHORIZED'));
  await expect(manager.bind()(false, write)).rejects.toMatchObject({ kind: 'UNAUTHORIZED' });
  expect(write).toHaveBeenCalledTimes(1);
});

it('cancels late business reads and old handles after account switching', async () => {
  const { manager } = fixture();
  await manager.login(async () => active, false);
  const bound = manager.bind();
  let finish!: (v: string) => void;
  const late = bound(true, () => new Promise<string>(resolve => { finish = resolve; }));
  await manager.login(async () => ({ ...active, user: { ...user, userId: 'another' } }), false);
  finish('old');
  await expect(late).rejects.toMatchObject({ kind: 'CANCELLED' });
  const read = jest.fn();
  await expect(bound(true, read)).rejects.toMatchObject({ kind: 'CANCELLED' });
  expect(read).not.toHaveBeenCalled();
});

it('rejects a regular user deep link and hides administrator navigation', async () => {
  process.env.EXPO_PUBLIC_API_URL = base;
  process.env.EXPO_PUBLIC_MOBILE_AUTH = 'enabled';
  jest.mocked(Secure.getItemAsync).mockResolvedValueOnce(active.refreshToken);
  global.fetch = jest.fn(async path => response(String(path).endsWith('/refresh') ? active : undefined));
  await renderRouter('./app', { initialUrl: '/users' });
  expect(await screen.findByText('My dashboard')).toBeTruthy();
  expect(screen.getByText('Projects')).toBeTruthy();
  expect(screen.queryByText('Users')).toBeNull();
  expect(jest.mocked(global.fetch).mock.calls.some(([url]) => String(url).includes('/users'))).toBe(false);
}, 30000);

it('opens both management routes from an authenticated admin home and returns home', async () => {
  process.env.EXPO_PUBLIC_API_URL = base;
  process.env.EXPO_PUBLIC_MOBILE_AUTH = 'enabled';
  jest.mocked(Secure.getItemAsync).mockResolvedValueOnce(active.refreshToken);
  global.fetch = jest.fn(async path => {
    if (String(path).endsWith('/health')) return response(undefined);
    if (String(path).endsWith('/refresh')) return response({ ...active, user: { ...user, type: 'admin' } });
    return response({ items: [], pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 0 } });
  });
  await renderRouter('./app', { initialUrl: '/dashboard' });
  expect(await screen.findByText('Administrator dashboard')).toBeTruthy();
  for (const name of ['Projects', 'Users']) {
    await fireEvent.press(screen.getByLabelText(name));
    expect(await screen.findByText('No ' + name.toLowerCase() + ' yet')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Home'));
    expect(await screen.findByText('Administrator dashboard')).toBeTruthy();
  }
}, 30000);
