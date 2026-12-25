type Environment = 'development' | 'staging' | 'production';

export function readEnvironment(mode = 'development', rawUrl?: string) {
  if (mode !== 'development' && mode !== 'staging' && mode !== 'production') {
    throw new Error('Invalid EXPO_PUBLIC_APP_ENV.');
  }
  const environment: Environment = mode;
  if (mode === 'development' && (!rawUrl || rawUrl === 'http://YOUR_LOCAL_IP:5000/api')) {
    return { environment, apiUrl: null };
  }

  const invalid = new Error('Set EXPO_PUBLIC_API_URL to a valid API base ending in /api.');
  if (!rawUrl || /[\s\\?#@]/.test(rawUrl) || /YOUR_LOCAL_IP/i.test(rawUrl)) throw invalid;
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw invalid;
  }
  const local = /^(localhost|127\.0\.0\.1|\[::1\]|(?:10\.\d+|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d+\.\d+)$/.test(url.hostname);
  const localHttp = mode === 'development' && local && url.protocol === 'http:';
  if ((!localHttp && url.protocol !== 'https:') || !url.hostname ||
      !/^https?:\/\/[^/]+\/api\/?$/.test(rawUrl) || url.pathname.replace(/\/$/, '') !== '/api') {
    throw invalid;
  }
  return { environment, apiUrl: url.origin + '/api' };
}

// Expo statically inlines public values. Never include credentials in this module.
export const config = readEnvironment(
  process.env.EXPO_PUBLIC_APP_ENV,
  process.env.EXPO_PUBLIC_API_URL,
);
