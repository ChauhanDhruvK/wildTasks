import { diagnosticsEnabled, runDiagnostics } from '../src/database/diagnostics';
import { useState } from 'react';
import { useAuth } from '../src/auth/AuthProvider';
import { Redirect, router } from 'expo-router';
import { Text, View } from 'react-native';
import { ActionButton } from '../src/components/ActionButton';
import { Screen } from '../src/components/Screen';
import { WelcomeBanner } from '../src/components/WelcomeBanner';
import { font, space, usePalette } from '../src/theme';

export default function Welcome() {
  const palette = usePalette();
  const [result, setResult] = useState('');
  const { user } = useAuth();
  if (user) return <Redirect href="/dashboard" />;
  return (
    <Screen>
      <WelcomeBanner />
      <View style={{ gap: space.md }}>
        <Text accessibilityRole="header" style={{ fontFamily: font.bold, fontSize: 22, color: palette.ink }}>
          Get started
        </Text>
        <ActionButton icon="login" label="Login" onPress={() => router.push('/login')} />
        <ActionButton outlined icon="register" label="Registration" onPress={() => router.push('/register')} />
        {__DEV__ && diagnosticsEnabled() && <>
          <ActionButton outlined label="Check sample database" disabled={result === 'Checking…'} onPress={() => {
            setResult('Checking…');
            void runDiagnostics().then(setResult, () => setResult('Sample check failed.'));
          }} />
          <Text accessibilityLiveRegion="polite" style={{ color: palette.ink }}>{result}</Text>
        </>}
      </View>
    </Screen>
  );
}
