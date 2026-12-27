import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../../api/errors';
import { useDatabase } from '../../database/DatabaseProvider';
import { loadConfig } from '../../config/environment';
import type { Account } from '../../database/types';
import { initialQuery, type Page, type Query, type Resource, type Entity } from './model';
import type { Service } from './service';

type Result = { query: Query; page?: Page; error?: ApiError; time?: string; cached?: boolean };
export const safeError = (error: unknown) => error instanceof ApiError ? error : new ApiError('SERVER');

export function useDirectory(service: Service, resource: Resource, actor: Account) {
  const [query, setQuery] = useState(() => initialQuery(resource));
  const [search, setSearch] = useState('');
  const [result, setResult] = useState<Result>();
  const [busy, setBusy] = useState(true);
  const [revision, refresh] = useState(0);
  const [notice, setNotice] = useState('');
  const active = useRef<AbortController | null>(null);
  const db = useDatabase();
  // Only isolated staging with synthetic records may opt in before native acceptance.
  const store = actor.type === 'admin' && db.status === 'ready' && __DEV__ &&
    loadConfig().environment === 'staging' && process.env.EXPO_PUBLIC_DIRECTORY_CACHE === 'synthetic'
    ? db.store : undefined;
  const cache = useCallback(async (rows: Entity[], deleted?: string) => {
    if (!store) return false;
    try {
      if (deleted) await store[resource].evict(deleted);
      else await store.cacheDirectory(actor.userId, rows);
      return true;
    } catch { return false; }
  }, [actor.userId, resource, store]);
  function change(patch: Partial<Query>) {
    active.current?.abort();
    setQuery(old => ({ ...old, page: 1, ...patch }));
  }
  function reload() {
    active.current?.abort();
    refresh(n => n + 1);
  }
  function invalidate(message: string) {
    setNotice(message);
    setResult(undefined);
    reload();
  }
  useEffect(() => {
    if (search === query.search) return;
    const timer = setTimeout(() => {
      active.current?.abort();
      setQuery(old => ({ ...old, search, page: 1 }));
    }, 300);
    return () => clearTimeout(timer);
  }, [query.search, search]);

  useEffect(() => {
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    async function load() {
      setBusy(true);
      try {
        const page = await service.list(query, signal);
        if (signal.aborted) return;
        const last = Math.max(1, page.pagination.totalPages);
        if (query.page > last) {
          setQuery({ ...query, page: last });
          return;
        }
        const cached = await cache(page.items);
        if (!signal.aborted) setResult({ query, page, time: new Date().toLocaleTimeString(), cached });
      } catch (e) {
        if (signal.aborted) return;
        const error = safeError(e);
        // Never serve a directory or a personal assignment from a failed read.
        const retain = resource === 'projects' && actor.type === 'admin' && ['NETWORK','TIMEOUT'].includes(error.kind);
        setResult(old => retain && old?.query === query ? { ...old, error } : { query, error });
      } finally {
        if (!signal.aborted) setBusy(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [service, query, revision, cache, resource, actor.type]);
  return { query, search, setSearch, change, reload, invalidate, busy, notice, cache,
    result: result?.query === query ? result : undefined };
}
