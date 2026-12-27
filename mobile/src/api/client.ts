import { loadConfig, readEnvironment } from '../config/environment';
import { ApiError, httpError } from './errors';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type Options = {
  signal?: AbortSignal;
  timeoutMs?: number;
  query?: Record<string, string | boolean | number>;
  body?: unknown;
  bearer?: string;
};
export type ApiResponse<T> = { success: true; message: string; data: T };
type Decoder<T> = (value: unknown) => T;
type Settings = ReturnType<typeof readEnvironment>;

function requestUrl(base: string | null, path: string, query: Options['query']) {
  if (!base || !/^[\w-]+(?:\/[\w-]+)*$/.test(path) || /^api(?:\/|$)/i.test(path)) throw new ApiError('CONFIG');
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) params.append(key, String(value));
  const suffix = params.toString();
  return base + '/' + path + (suffix ? '?' + suffix : '');
}

async function attempt<T>(url: string, init: RequestInit, signal: AbortSignal | undefined,
  timeout: number, decode: Decoder<T>): Promise<ApiResponse<T>> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, timeout);
  try {
    // Keep native credential exchange separate from the browser cookie protocol.
    const response = await fetch(url, { ...init, credentials: 'omit', redirect: 'error', signal: controller.signal });
    const text = await response.text();
    if (controller.signal.aborted) throw new ApiError('CANCELLED');
    let value;
    try {
      value = JSON.parse(text);
    } catch {
      if (!response.ok) throw httpError(response.status, null);
      throw new ApiError('INVALID');
    }
    if (!response.ok || value?.success === false) throw httpError(response.status, value);
    if (value?.success !== true || typeof value.message !== 'string') throw new ApiError('INVALID');
    try {
      return { success: true, message: value.message, data: decode(value.data) };
    } catch {
      throw new ApiError('INVALID');
    }
  } catch (error) {
    if (signal?.aborted) throw new ApiError('CANCELLED');
    if (controller.signal.aborted) throw new ApiError('TIMEOUT');
    throw error instanceof ApiError ? error : new ApiError('NETWORK');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

function pause(signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, 300);
    function abort() {
      clearTimeout(timer);
      reject(new ApiError('CANCELLED'));
    }
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
  });
}

export function createClient(settings: Settings = loadConfig()) {
  const { apiUrl, environment } = readEnvironment(settings.environment, settings.apiUrl ?? undefined);
  return async function request<T>(method: Method, path: string, decode: Decoder<T>, options: Options = {}) {
    const { body, query, signal, timeoutMs = 6000 } = options;
    const url = requestUrl(apiUrl, path, query);
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 120000 ||
        (method === 'GET' && body !== undefined)) throw new ApiError('CONFIG');
    const init: RequestInit = { method, headers: { Accept: 'application/json' } };
    if (body !== undefined) {
      try {
        init.body = JSON.stringify(body);
        init.headers = { ...init.headers, 'Content-Type': 'application/json' };
      } catch {
        throw new ApiError('BAD_REQUEST');
      }
    }
    if (options.bearer) {
      if (!url.startsWith('https://') || !/^[\w-]{43}$/.test(options.bearer)) throw new ApiError('CONFIG');
      init.headers = { ...init.headers, Authorization: 'Bearer ' + options.bearer };
    }
    for (let index = 0; ; index++) {
      if (signal?.aborted) throw new ApiError('CANCELLED');
      try {
        return await attempt(url, init, signal, timeoutMs, decode);
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        if (__DEV__ && environment === 'development') console.debug('[api]', method, error.kind, error.status);
        if (method !== 'GET') {
          if (['TIMEOUT', 'CANCELLED', 'NETWORK', 'INVALID', 'SERVER'].includes(error.kind)) {
            throw new ApiError('UNCERTAIN', error.status);
          }
          throw error;
        }
        if (index || !['NETWORK', 'TIMEOUT', 'UNAVAILABLE'].includes(error.kind)) throw error;
        await pause(signal);
      }
    }
  };
}
