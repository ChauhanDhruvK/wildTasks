import { DatabaseProvider } from '../../src/database/DatabaseProvider';
import { Redirect, Stack } from 'expo-router';
import { useAuth } from '../../src/auth/AuthProvider';

export default function PrivateLayout() {
  const { user, api } = useAuth();
  if (!user) return <Redirect href={api ? '/login' : '/'} />;
  return <DatabaseProvider key={user.userId + user.type}><Stack screenOptions={{ headerShown: false }} /></DatabaseProvider>;
}
