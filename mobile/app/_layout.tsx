import { AuthProvider } from '../src/auth/AuthProvider';
import { ConnectionProvider } from '../src/components/ConnectionStatus';
import { useEffect } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { usePalette } from '../src/theme';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const palette = usePalette();
  const [loaded, error] = useFonts({ DMSans_400Regular, DMSans_600SemiBold, DMSans_700Bold });
  useEffect(() => {
    if (loaded || error) SplashScreen.hide();
  }, [loaded, error]);
  if (!loaded && !error) return null;

  return (
    <ConnectionProvider>
      <StatusBar style="auto" />
      <AuthProvider><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.surface } }} /></AuthProvider>
    </ConnectionProvider>
  );
}
