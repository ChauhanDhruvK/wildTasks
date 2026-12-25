import type { PropsWithChildren } from 'react';
import { Link } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { config } from '../config/environment';
import { colors, font, radius, space, usePalette } from '../theme';
import { Icon } from './Icon';

export function Screen({ children, back = false }: PropsWithChildren<{ back?: boolean }>) {
  const palette = usePalette();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.surface }}>
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag" contentContainerStyle={[styles.container, back && styles.form]}>
        <View style={styles.brand}>
          {back && (
            <Link href="/" dismissTo asChild>
              <Pressable accessibilityLabel="Back to welcome" style={({ pressed }) => [
                styles.back, { backgroundColor: pressed ? palette.soft : palette.card },
              ]}>
                <Icon name="back" color={palette.primary} size={22} />
              </Pressable>
            </Link>
          )}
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
  form: { maxWidth: 540, gap: space.lg },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  back: { width: 48, height: 48, borderRadius: radius.pill, justifyContent: 'center', alignItems: 'center' },
  logo: { backgroundColor: colors.banner.sky, borderRadius: radius.sm, padding: space.sm },
  name: { fontFamily: font.bold, fontSize: 26, letterSpacing: -1, flexShrink: 1 },
  note: { fontFamily: font.regular, fontSize: 13, textAlign: 'center', marginBottom: space.lg },
});
