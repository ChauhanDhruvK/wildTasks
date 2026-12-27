import { useAuth } from '../src/auth/AuthProvider';
import { Redirect, router } from 'expo-router';
import { Text, View } from 'react-native';
import { ActionButton } from '../src/components/ActionButton';
import { Screen } from '../src/components/Screen';
import { WelcomeBanner } from '../src/components/WelcomeBanner';
import { font, space, usePalette } from '../src/theme';

export default function Welcome() {
  const palette = usePalette();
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
      </View>
    </Screen>
  );
}
