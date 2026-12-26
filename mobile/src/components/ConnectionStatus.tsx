import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { Pressable, Text, View } from 'react-native';
import { checkHealth, labels, type Health } from '../api/health';
import { config } from '../config/environment';
import { font, usePalette } from '../theme';

const Context = createContext<{ state: Health; retry: () => void } | null>(null);

export function ConnectionProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<Health>(config.apiUrl ? 'checking' : 'unconfigured');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!config.apiUrl) return;
    const controller = new AbortController();
    void checkHealth(controller.signal).then(next => {
      if (!controller.signal.aborted) setState(next);
    });
    return () => controller.abort();
  }, [revision]);
  function retry() {
    setState('checking');
    setRevision(value => value + 1);
  }
  return <Context.Provider value={{ state, retry }}>{children}</Context.Provider>;
}

export function ConnectionStatus() {
  const connection = useContext(Context);
  const palette = usePalette();
  if (!connection) return null;
  const { state, retry } = connection;
  return (
    <View style={{ alignItems: 'center' }}>
      <Text accessibilityLiveRegion="polite" style={{ color: palette.muted, fontFamily: font.regular, textAlign: 'center' }}>
        Mobile preview · {config.invalid ? 'Invalid API configuration. Check the environment and /api URL.'
          : config.environment + ' · ' + labels[state]}
      </Text>
      {config.apiUrl && state !== 'checking' && (
        <Pressable accessibilityRole="button" onPress={retry}
          style={{ minHeight: 48, minWidth: 80, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: palette.primary, fontFamily: font.bold }}>{state === 'connected' ? 'Refresh' : 'Retry'}</Text>
        </Pressable>
      )}
    </View>
  );
}
