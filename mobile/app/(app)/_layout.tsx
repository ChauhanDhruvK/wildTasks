import { Redirect, Stack } from 'expo-router';
import { useAuth } from '../../src/auth/AuthProvider';

export default function PrivateLayout() {
  const { user, api } = useAuth();
  if (!user) return <Redirect href={api ? '/login' : '/'} />;
  return <Stack key={user.userId} screenOptions={{ headerShown: false }} />;
}
