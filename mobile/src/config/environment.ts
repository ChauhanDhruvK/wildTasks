const placeholder = 'http://YOUR_LOCAL_IP:5000/api';

type Environment = 'development' | 'staging' | 'production';

export function readEnvironment(mode = 'development', rawUrl?: string) {
  if (mode !== 'development' && mode !== 'staging' && mode !== 'production') {
    throw new Error('Invalid EXPO_PUBLIC_APP_ENV.');
  }
  const environment: Environment = mode;
  if (mode === 'development' && (!rawUrl || rawUrl === placeholder)) {
    return { environment, apiUrl: null };
  }

  const invalid = new Error('Set EXPO_PUBLIC_API_URL to a valid API base ending in /api.');
  if (!rawUrl || /[\s\\?#@]/.test(rawUrl) || /YOUR_(LOCAL_IP|COMPUTER_LAN_IP|STAGING_BACKEND|PRODUCTION_BACKEND)/i.test(rawUrl)) throw invalid;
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

export type ApiConfig = ReturnType<typeof readEnvironment> & {
  issue?: 'missing' | 'placeholder' | 'invalid';
};

// Expo transforms these exact dot accesses. Read at use time so a refreshed
// development environment does not leave a module-level snapshot behind.
export function loadConfig(): ApiConfig {
  const mode = process.env.EXPO_PUBLIC_APP_ENV;
  const url = process.env.EXPO_PUBLIC_API_URL;
  try {
    const settings = readEnvironment(mode, url);
    if (settings.apiUrl) return settings;
    return { ...settings, issue: url === placeholder ? 'placeholder' : 'missing' };
  } catch {
    // Fail closed without disclosing a rejected URL or guessing a LAN host.
    return { environment: 'production', apiUrl: null, issue: 'invalid' };
  }
}
