import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import type { AuthApi, Session } from '../api/auth';
import { ApiError } from '../api/errors';

export function deviceStorage(scope: string) {
  const key = Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, scope)
    .then(id => 'wildtasks.refresh.' + id);
  return {
    read: async () => SecureStore.getItemAsync(await key),
    write: async (value: string) => SecureStore.setItemAsync(await key, value, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    }),
    clear: async () => SecureStore.deleteItemAsync(await key),
  };
}

export function sessionManager(api: AuthApi, storage: ReturnType<typeof deviceStorage>,
  publish: (value: Session | null) => void) {
  let current: Session | null = null;
  let persist = false;
  let generation = 0;
  let rotating: Promise<void> | undefined;
  let pending = Promise.resolve();
  function save(action: () => Promise<void>) {
    const result = pending.then(action);
    pending = result.catch(() => {});
    return result;
  }
  async function accept(value: Session, remember: boolean, version: number) {
    if (version !== generation) return;
    await save(() => remember ? storage.write(value.refreshToken) : storage.clear());
    if (version !== generation) return;
    current = value;
    persist = remember;
    publish(value);
  }
  async function logout() {
    const previous = current;
    generation++;
    current = null;
    rotating = undefined;
    publish(null);
    await Promise.all([save(storage.clear), previous ? api.logout(previous.refreshToken) : Promise.resolve()]);
  }
  function renew(restoring = false) {
    if (rotating) return rotating;
    const version = generation;
    const previous = current;
    const task = (async () => {
      const refresh = restoring ? await storage.read() : previous?.refreshToken;
      if (!refresh || version !== generation) return;
      try {
        const next = await api.refresh(refresh);
        if (previous && (next.user.userId !== previous.user.userId || next.user.type !== previous.user.type)) throw new ApiError('UNAUTHORIZED');
        await accept(next, restoring || persist, version);
      } catch (error) {
        if (version === generation) {
          current = null;
          publish(null);
          await save(storage.clear);
        }
        throw error;
      }
    })();
    rotating = task;
    const clear = () => { if (rotating === task) rotating = undefined; };
    void task.then(clear, clear);
    return task;
  }
  async function recheck() {
    const before = current;
    if (!before) return;
    try {
      const user = await api.me(before.accessToken);
      if (current !== before) return;
      if (user.userId !== before.user.userId || user.type !== before.user.type) throw new ApiError('FORBIDDEN');
      current = { ...before, user };
      publish(current);
    } catch (error) {
      if (current !== before) return;
      if (error instanceof ApiError && error.kind === 'UNAUTHORIZED') return renew();
      await logout();
      throw error;
    }
  }
  // Bind a request to the login generation. Refresh can rotate credentials,
  // but switching accounts or signing out invalidates even late responses.
  function bind() {
    const version = generation;
    function active() {
      if (!current || version !== generation) throw new ApiError('CANCELLED');
      return current;
    }
    return async function authorized<T>(read: boolean, operation: (token: string) => Promise<T>): Promise<T> {
      for (let attempt = 0; ; attempt++) {
        const token = active().accessToken;
        try {
          const result = await operation(token);
          active();
          return result;
        } catch (error) {
          const latest = active();
          if (error instanceof ApiError && error.kind === 'FORBIDDEN') await recheck();
          if (!(error instanceof ApiError) || error.kind !== 'UNAUTHORIZED') throw error;
          if (attempt) {
            await logout();
            throw error;
          }
          if (latest.accessToken === token) await renew();
          active();
          if (!read) throw error;
        }
      }
    };
  }
  return {
    bind, renew, logout, recheck,
    async login(operation: () => Promise<Session>, remember: boolean) {
      const version = ++generation;
      await accept(await operation(), remember, version);
    },
    dispose() { generation++; current = null; rotating = undefined; },
  };
}
