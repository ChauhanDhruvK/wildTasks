import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { loadConfig } from '../config/environment';
import { initialize, type LocalStore } from './repositories';
import { type Account, requireValid, StorageError, uuid } from './types';
import type { Sql } from './migrations';

// Serialize key creation and handle replacement, including rapid retries and remounts.
let opening = Promise.resolve();
let current: LocalStore | undefined;
export async function unlock(db: Sql, key: string) {
  requireValid(/^[a-f0-9]{64}$/.test(key));
  // SQLCipher's key PRAGMA does not accept bound parameters. Only hex from SecureStore.
  await db.execAsync(`PRAGMA key = "x'${key}'"`);
  const cipher = await db.getFirstAsync<{ cipher_version: string }>('PRAGMA cipher_version');
  requireValid(cipher?.cipher_version);
  await db.getFirstAsync('SELECT count(*) FROM sqlite_master');
}

export function openAccount({ userId, type }: Account) {
  const result = opening.then(async () => {
    let db: Sql | undefined;
    try {
      const previous = current;
      current = undefined;
      await previous?.close();
      const { environment, apiUrl } = loadConfig();
      requireValid(apiUrl?.startsWith('https://'));
      uuid(userId);
      const scope = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,
        JSON.stringify([environment, apiUrl, userId, type]));
      const alias = 'wildtasks.sqlite.' + scope;
      let key = await SecureStore.getItemAsync(alias);
      if (key === null) {
        const bytes = await Crypto.getRandomBytesAsync(32);
        key = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
        await SecureStore.setItemAsync(alias, key, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
      }
      const { openDatabaseAsync } = await import('expo-sqlite');
      db = await openDatabaseAsync(scope + '.db', { useNewConnection: true });
      await unlock(db, key);
      const store = await initialize(db, scope, { userId, type });
      // Existing APIs cannot revalidate a cached snapshot across sessions.
      await store.replaceSnapshot({ projects: [], tasks: [], users: [], logs: [] });
      current = store;
      return store;
    } catch {
      await db?.closeAsync().catch(() => {});
      throw new StorageError();
    }
  });
  opening = result.then(() => {}, () => {});
  return result;
}
