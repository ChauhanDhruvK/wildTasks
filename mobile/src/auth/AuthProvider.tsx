import { management } from '../features/management/service';
import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { ActivityIndicator, AppState } from 'react-native';
import { authApi, type AuthApi, type Session, type Profile } from '../api/auth';
import { loadConfig } from '../config/environment';
import { deviceStorage, sessionManager } from './session';

type Auth = {
  api?: AuthApi;
  directory?: ReturnType<typeof management>;
  user?: Profile;
  notice: string;
  login: (operation: () => Promise<Session>, remember: boolean) => Promise<void>;
  logout: () => Promise<void>;
};
const Context = createContext<Auth | null>(null);
export function useAuth() {
  const auth = useContext(Context);
  if (!auth) throw new Error('Missing authentication provider.');
  return auth;
}

export function AuthProvider({ children }: PropsWithChildren) {
  const { apiUrl, environment } = loadConfig();
  const enabled = apiUrl?.startsWith('https://') && process.env.EXPO_PUBLIC_MOBILE_AUTH === 'enabled';
  const scope = enabled ? environment + ':' + apiUrl : '';
  return <Boundary key={scope} scope={scope}>{children}</Boundary>;
}

function Boundary({ children, scope }: PropsWithChildren<{ scope: string }>) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(scope));
  const [notice, setNotice] = useState('');
  const api = useMemo(() => scope ? authApi(loadConfig()) : undefined, [scope]);
  const manager = useMemo(() => api ? sessionManager(api, deviceStorage(scope), setSession) : undefined, [api, scope]);

  useEffect(() => {
    if (!manager) return;
    let active = true;
    const failed = () => { if (active) setNotice('Session unavailable. Please sign in again.'); };
    void manager.renew(true).catch(failed).finally(() => { if (active) setLoading(false); });
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void manager.recheck().catch(failed);
    });
    return () => { active = false; listener.remove(); manager.dispose(); };
  }, [manager]);
  useEffect(() => {
    if (!manager || !session?.refreshToken) return;
    const timer = setTimeout(() => {
      void manager.renew().catch(() => setNotice('Session expired. Please sign in again.'));
    }, Math.max(1000, (session.expiresIn - 20) * 1000));
    return () => clearTimeout(timer);
  }, [manager, session?.refreshToken, session?.expiresIn]);

  const userId = session?.user.userId;
  const type = session?.user.type;
  const directory = useMemo(() => manager && userId && type
    ? management({ userId, type }, manager.bind()) : undefined, [manager, userId, type]);
  if (loading) return <ActivityIndicator accessibilityLabel="Restoring session" style={{ flex: 1 }} />;
  return <Context.Provider value={{
    api, directory, user: session?.user, notice,
    async login(operation, remember) {
      if (!manager) throw new Error('Unavailable');
      setNotice('');
      await manager.login(operation, remember);
    },
    async logout() {
      try { await manager?.logout(); }
      catch { setNotice('Session cleanup could not be confirmed. Reconnect and contact your administrator.'); }
    },
  }}>{children}</Context.Provider>;
}
