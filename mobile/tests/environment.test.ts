import { readEnvironment } from '../src/config/environment';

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
