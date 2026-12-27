import { router } from 'expo-router';
import { Text } from 'react-native';
import { useAuth } from '../../src/auth/AuthProvider';
import { ActionButton } from '../../src/components/ActionButton';
import { Screen } from '../../src/components/Screen';
import { font, usePalette } from '../../src/theme';

export default function Profile() {
  const { user, logout } = useAuth();
  const colors = usePalette();
  if (!user) return null;
  return (
    <Screen>
      <Text accessibilityRole="header" style={{ color: colors.ink, fontFamily: font.bold, fontSize: 26 }}>Profile</Text>
      {user.name && <Text style={{ color: colors.ink, fontFamily: font.medium }}>{user.name}</Text>}
      {Object.entries({ Email: user.email, Mobile: user.mobile, Role: user.type, 'User ID': user.userId }).map(([key, value]) =>
        <Text key={key} style={{ color: colors.ink, fontFamily: font.medium }}>{key}{'\n'}{value}</Text>)}
      <ActionButton label="Dashboard" onPress={() => router.replace('/dashboard')} />
      <ActionButton label="Logout" outlined onPress={logout} />
    </Screen>
  );
}
