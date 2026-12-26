import { createClient } from './client';
import { ApiError } from './errors';
import { loadConfig } from '../config/environment';

export const labels = {
  invalid: 'Invalid API configuration. Check the environment and /api URL.',
  unconfigured: 'Not configured',
  checking: 'Checking connection…',
  connected: 'Backend connected',
  unavailable: 'Backend unavailable',
  offline: 'Network unavailable',
  unreachable: 'Unable to reach backend',
  limited: 'Request limit reached. Retry later.',
};
export type Health = keyof typeof labels;

export async function checkHealth(signal: AbortSignal, config = loadConfig()): Promise<Health> {
  if (!config.apiUrl) return config.issue === 'invalid' ? 'invalid' : 'unconfigured';
  // Only report offline when the platform explicitly indicates it.
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  try {
    const result = await createClient(config)('GET', 'health', () => undefined, { signal });
    return result.message === 'wildTasks backend is running' ? 'connected' : 'unavailable';
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.kind === 'LIMITED') return 'limited';
      if (error.kind === 'NETWORK' || error.kind === 'TIMEOUT') return 'unreachable';
    }
    return 'unavailable';
  }
}
