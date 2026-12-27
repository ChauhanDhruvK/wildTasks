import { createClient } from '../../api/client';
import { ApiError } from '../../api/errors';
import type { sessionManager } from '../../auth/session';
import type { Account } from '../../database/types';
import { canWrite, decode, decodePage, idCheck, keyOf, parameters, validate,
  type Entity, type Fields, type Query, type Resource } from './model';

type Authorized = ReturnType<ReturnType<typeof sessionManager>['bind']>;
export function management(actor: Account, authorize: Authorized) {
  const request = createClient();
  return (resource: Resource) => {
    if (resource === 'users' && actor.type !== 'admin') throw new ApiError('FORBIDDEN');
    function path(id: string) {
      idCheck(id);
      return resource + '/' + id;
    }
    return {
      list: (query: Query, signal: AbortSignal) => authorize(true, async bearer =>
        (await request('GET', resource, raw => decodePage(resource, raw, query),
          { bearer, signal, query: parameters(resource, query) })).data),
      get: (id: string, signal: AbortSignal) => authorize(true, async bearer =>
        (await request('GET', path(id), raw => decode(resource, raw, id), { bearer, signal })).data),
      async save(values: Fields, original?: Entity) {
        const id = original && keyOf(original);
        if (!canWrite(actor, resource, id)) throw new ApiError('FORBIDDEN');
        const { changes, errors } = validate(resource, values, original);
        if (Object.keys(errors).length || !Object.keys(changes).length) throw new ApiError('VALIDATION');
        return authorize(false, async bearer => (await request(original ? 'PUT' : 'POST',
          id === undefined ? resource : path(id), raw => decode(resource, raw, id), { bearer, body: changes })).data);
      },
      async remove(id: string) {
        if (!canWrite(actor, resource, id)) throw new ApiError('FORBIDDEN');
        return authorize(false, async bearer => (await request('DELETE', path(id), raw => {
          const result = raw as { deleted: boolean; id: string };
          if (result?.id !== id || result.deleted !== true) throw new ApiError('INVALID');
          return id;
        }, { bearer })).data);
      },
    };
  };
}
export type Service = ReturnType<ReturnType<typeof management>>;
