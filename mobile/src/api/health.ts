import { createClient } from './client';
import { ApiError } from './errors';
import { config } from '../config/environment';

export const labels = {
  unconfigured: 'Not configured',
  checking: 'Checking connection…',
  connected: 'Backend connected',
  unavailable: 'Backend unavailable',
  offline: 'Network unavailable',
  unreachable: 'Unable to reach backend',
  limited: 'Request limit reached. Retry later.',
};
export type Health = keyof typeof labels;

export async function checkHealth(signal: AbortSignal): Promise<Health> {
  if (!config.apiUrl) return 'unconfigured';
  // Only report offline when the platform explicitly indicates it.
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  try {
    const result = await createClient()('GET', 'health', () => undefined, { signal });
    return result.message === 'wildTasks backend is running' ? 'connected' : 'unavailable';
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.kind === 'LIMITED') return 'limited';
      if (error.kind === 'NETWORK' || error.kind === 'TIMEOUT') return 'unreachable';
    }
    return 'unavailable';
  }
}
