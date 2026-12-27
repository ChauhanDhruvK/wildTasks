import { Redirect, Stack } from 'expo-router';
import { useAuth } from '../../src/auth/AuthProvider';

export default function PublicLayout() {
  const { user } = useAuth();
  return user ? <Redirect href="/dashboard" /> : <Stack screenOptions={{ headerShown: false }} />;
}
