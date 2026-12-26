import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { Pressable, Text, View } from 'react-native';
import { checkHealth, labels, type Health } from '../api/health';
import { loadConfig, type ApiConfig } from '../config/environment';
import { font, usePalette } from '../theme';

type Connection = { state: Health; retry: () => void; settings: ApiConfig };
const Context = createContext<Connection | null>(null);

export function ConnectionProvider({ children }: PropsWithChildren) {
  const { apiUrl, environment, issue } = loadConfig();
  const settings = useMemo(() => ({ apiUrl, environment, issue }), [apiUrl, environment, issue]);
  const [revision, setRevision] = useState(0);
  const [probe, setProbe] = useState<{ settings: ApiConfig; state: Health }>();
  const state = !apiUrl ? (issue === 'invalid' ? 'invalid' : 'unconfigured')
    : probe?.settings === settings ? probe.state : 'checking';

  useEffect(() => {
    if (__DEV__ && process.env.NODE_ENV !== 'test') {
      console.info('[wildTasks] EXPO_PUBLIC_API_URL:', issue ?? 'configured',
        issue ? 'Check mobile/.env and fully reload Expo Go.' : environment);
    }
    if (!apiUrl) return;
    const controller = new AbortController();
    void checkHealth(controller.signal, settings).then(next => {
      if (!controller.signal.aborted) setProbe({ settings, state: next });
    });
    return () => controller.abort();
  }, [apiUrl, environment, issue, revision, settings]);
  function retry() {
    setProbe(undefined);
    setRevision(value => value + 1);
  }
  return <Context.Provider value={{ state, retry, settings }}>{children}</Context.Provider>;
}

export function ConnectionStatus() {
  const connection = useContext(Context);
  const palette = usePalette();
  if (!connection) return null;
  const { state, retry, settings } = connection;
  return (
    <View style={{ alignItems: 'center' }}>
      <Text accessibilityLiveRegion="polite" style={{ color: palette.muted, fontFamily: font.regular, textAlign: 'center' }}>
        Mobile preview · {state === 'invalid' ? labels[state] : settings.environment + ' · ' + labels[state]}
      </Text>
      {__DEV__ && state === 'unconfigured' && (
        <Text style={{ color: palette.muted, fontFamily: font.regular, textAlign: 'center' }}>
          {settings.issue === 'placeholder' ? 'Replace YOUR_LOCAL_IP' : 'Set EXPO_PUBLIC_API_URL'} in mobile/.env and reload Expo Go.
        </Text>
      )}
      {settings.apiUrl && state !== 'checking' && (
        <Pressable accessibilityRole="button" onPress={retry}
          style={{ minHeight: 48, minWidth: 80, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: palette.primary, fontFamily: font.bold }}>{state === 'connected' ? 'Refresh' : 'Retry'}</Text>
        </Pressable>
      )}
    </View>
  );
}
