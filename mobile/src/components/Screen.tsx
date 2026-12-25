import type { PropsWithChildren } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { config } from '../config/environment';
import { font, radius, space, usePalette } from '../theme';

export function Screen({ children }: PropsWithChildren) {
  const palette = usePalette();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.surface }}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.brand}>
          <View style={styles.logo}>
            <Image source={require('../../assets/pine.png')} style={{ width: 28, height: 30 }} contentFit="contain" />
          </View>
          <Text style={[styles.name, { color: palette.ink }]}>wild<Text style={{ color: palette.primary }}>Tasks</Text></Text>
        </View>
        {children}
        <Text style={[styles.note, { color: palette.muted }]}>
          Mobile preview · {config.environment} · No server connection
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%', maxWidth: 780, alignSelf: 'center', padding: space.lg, gap: space.xl },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  logo: { backgroundColor: '#e6f2e9', borderRadius: radius.sm, padding: space.sm },
  name: { fontFamily: font.bold, fontSize: 26, letterSpacing: -1, flexShrink: 1 },
  note: { fontFamily: font.regular, fontSize: 13, textAlign: 'center', marginBottom: space.lg },
});
