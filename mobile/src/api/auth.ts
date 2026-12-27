import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as Browser from 'expo-web-browser';
import { createClient } from './client';
import { ApiError } from './errors';
import type { ApiConfig } from '../config/environment';

export type Profile = { name?: string; userId: string; email: string; type: 'admin' | 'user'; mobile: string };
export type Session = { user: Profile; accessToken: string; refreshToken: string; expiresIn: number };

const token = (value: unknown) => typeof value === 'string' && /^[\w-]{43}$/.test(value);
function profile(raw: unknown): Profile {
  const p = raw as Profile;
  if (typeof p?.userId !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(p.userId) ||
      typeof p.email !== 'string' || typeof p.mobile !== 'string' || !['admin', 'user'].includes(p.type)) {
    throw new ApiError('INVALID');
  }
  if (p.name !== undefined && typeof p.name !== 'string') throw new ApiError('INVALID');
  return { name: p.name, userId: p.userId, email: p.email, mobile: p.mobile, type: p.type };
}
function session(raw: unknown): Session {
  const s = raw as Session;
  if (!token(s?.accessToken) || !token(s.refreshToken) || !Number.isInteger(s.expiresIn) ||
      s.expiresIn < 1 || s.expiresIn > 600) throw new ApiError('INVALID');
  return { user: profile(s.user), accessToken: s.accessToken, refreshToken: s.refreshToken, expiresIn: s.expiresIn };
}

export function authApi(settings: ApiConfig) {
  if (!settings.apiUrl?.startsWith('https://')) throw new ApiError('CONFIG');
  const request = createClient(settings);
  const prefix = 'mobile/v1/auth/';
  async function post<T>(path: string, body: object, decode: (value: unknown) => T) {
    return (await request('POST', prefix + path, decode, { body, timeoutMs: 15000 })).data;
  }
  const done = () => undefined;
  async function google(remember: boolean) {
    const bytes = await Crypto.getRandomBytesAsync(32);
    const secret = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
    const proof = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, secret);
    const { url, state } = await post('challenge', { platform: Platform.OS, proof }, raw => {
      const challenge = raw as { url: string; state: string };
      const target = new URL(challenge.url);
      if (target.origin !== 'https://accounts.google.com' || !token(challenge.state) ||
          target.searchParams.get('state') !== challenge.state) throw new ApiError('INVALID');
      return challenge;
    });
    const redirect = 'wildtasks://google-return';
    const result = await Browser.openAuthSessionAsync(url, redirect);
    if (result.type !== 'success') throw new ApiError('CANCELLED');
    const returned = new URL(result.url);
    const ticket = returned.searchParams.get('ticket');
    if (!result.url.startsWith(redirect + '?') || returned.searchParams.get('state') !== state ||
        !token(ticket)) throw new ApiError('UNAUTHORIZED');
    return post('exchange', { ticket, secret, remember }, session);
  }
  return {
    google,
    login: (email: string, password: string, remember: boolean) => post('login', { email, password, remember }, session),
    refresh: (refreshToken: string) => post('refresh', { refreshToken }, session),
    logout: (refreshToken: string) => post('logout', { refreshToken }, done),
    me: async (bearer: string) => (await request('GET', prefix + 'me', profile, { bearer })).data,
    code: (path: 'forgot' | 'invitation', email: string) => post(path, { email }, done),
    finish: (path: 'register' | 'reset', data: { email: string; password: string; confirm: string;
      code: string; name?: string; terms?: boolean }) => post(path, data, done),
  };
}
export type AuthApi = ReturnType<typeof authApi>;

export function authError(error: unknown) {
  if (!(error instanceof ApiError)) return 'Could not complete this request. Check your connection.';
  if (error.kind === 'UNAUTHORIZED') return 'Sign-in or verification failed. Check your details or request a fresh code.';
  if (error.kind === 'UNCERTAIN') return 'The request may have completed. Check your account before retrying.';
  return error.message;
}
