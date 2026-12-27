import { router } from 'expo-router';
import { Text } from 'react-native';
import { useAuth } from '../../src/auth/AuthProvider';
import { ActionButton } from '../../src/components/ActionButton';
import { Screen } from '../../src/components/Screen';
import { WelcomeBanner } from '../../src/components/WelcomeBanner';
import { font, usePalette } from '../../src/theme';

export default function Dashboard() {
  const { user, logout } = useAuth();
  const colors = usePalette();
  return (
    <Screen>
      <WelcomeBanner />
      <Text accessibilityRole="header" style={{ color: colors.ink, fontFamily: font.bold, fontSize: 24 }}>
        {user?.type === 'admin' ? 'Administrator dashboard' : 'My dashboard'}
      </Text>
      <ActionButton label="Projects" onPress={() => router.push('/projects')} />
      {user?.type === 'admin' && <ActionButton label="Users" outlined onPress={() => router.push('/users')} />}
      <ActionButton label="Profile" icon="profile" onPress={() => router.push('/profile')} />
      <ActionButton label="Logout" outlined onPress={logout} />
    </Screen>
  );
}
