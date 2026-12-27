import { createContext, useContext, useLayoutEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { AppState, Text, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { ActionButton } from '../components/ActionButton';
import { usePalette } from '../theme';
import { openAccount } from './connection';
import type { LocalStore } from './repositories';

type State = { status: 'loading' | 'locked' | 'error' } | { status: 'ready'; store: LocalStore };
const Context = createContext<State>({ status: 'locked' });
export const useDatabase = () => useContext(Context);

export function DatabaseProvider({ children }: PropsWithChildren) {
  const { user } = useAuth();

  const [attempt, retry] = useState(0);
  const request = useMemo(() => ({ user, attempt }), [user, attempt]);
  const [result, setResult] = useState<{ request: typeof request; value: State }>();
  const state: State = !user || AppState.currentState === 'background' ? { status: 'locked' }
    : result?.request === request ? result.value : { status: 'loading' };
  useLayoutEffect(() => {
    const setState = (value: State) => setResult({ request, value });
    if (!user || AppState.currentState === 'background') {
      return;
    }
    let valid = true;
    let store: LocalStore | undefined;
    const lock = () => {
      valid = false;
      void store?.close().catch(() => {});
    };
    // AuthProvider publishes a fresh profile after its foreground identity check.
    const listener = AppState.addEventListener('change', phase => {
      if (phase !== 'active') {
        lock();
        setState({ status: 'locked' });
      }
    });

    void openAccount(user).then(value => {
      store = value;
      if (!valid) return lock();
      setState({ status: 'ready', store });
    }).catch(() => { if (valid) setState({ status: 'error' }); });
    return () => { listener.remove(); lock(); };
  }, [user, request]);
  const colors = usePalette();
  return <Context.Provider value={state}>
    {children}
    {state.status === 'error' && <View style={{ backgroundColor: colors.surface, padding: 16 }}>
      <Text accessibilityRole="alert" style={{ color: colors.ink }}>Encrypted storage unavailable. Local data is locked.</Text>
      <ActionButton label="Retry storage" onPress={() => retry(value => value + 1)} />
    </View>}
    {state.status === 'loading' && <Text accessibilityLiveRegion="polite" style={{ color: colors.ink }}>Opening local storage…</Text>}
  </Context.Provider>;
}
