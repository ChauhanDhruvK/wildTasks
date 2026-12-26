import { loadConfig, readEnvironment } from '../src/config/environment';

it('works with no local settings and with the example placeholder', () => {
  expect(readEnvironment()).toEqual({ environment: 'development', apiUrl: null });
  expect(readEnvironment('development', 'http://YOUR_LOCAL_IP:5000/api').apiUrl).toBeNull();
});

it.each(['localhost', '10.0.2.2', '192.168.1.50', '172.16.0.2', '127.0.0.1'])(
  'accepts a local development address on %s', host => {
    const url = 'http://' + host + ':5000/api';
    expect(readEnvironment('development', url + '/').apiUrl).toBe(url);
  },
);

it('allows a public HTTPS staging base', () => {
  expect(readEnvironment('staging', 'https://example.org/api').apiUrl).toBe('https://example.org/api');
});

it.each([
  ['invalid', 'https://example.org/api'], ['production', ''], ['staging', 'http://localhost/api'],
  ['development', 'http://example.org/api'], ['development', 'file:///api'],
  ['development', 'https://example.org/api?key=example'], ['development', 'https://user@example.org/api'],
  ['development', 'https://example.org/wrong'], ['development', 'bad input'],
])('rejects unsafe or malformed %s configuration %s', (mode, url) => {
  expect(() => readEnvironment(mode, url)).toThrow();
});

it.each(['production', 'staging'])('requires HTTPS for Expo %s even on a private network', mode => {
  try {
    process.env.EXPO_PUBLIC_APP_ENV = mode;
    process.env.EXPO_PUBLIC_API_URL = 'http://10.50.20.30:5000/api';
    expect(loadConfig()).toMatchObject({ apiUrl: null, issue: 'invalid' });
    process.env.EXPO_PUBLIC_API_URL = 'https://example.org/api/';
    expect(loadConfig()).toEqual({ environment: mode, apiUrl: 'https://example.org/api' });
  } finally {
    process.env.EXPO_PUBLIC_APP_ENV = 'development';
    delete process.env.EXPO_PUBLIC_API_URL;
  }
});
