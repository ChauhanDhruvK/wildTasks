import { Link } from 'expo-router';
import { Icon } from '../src/components/Icon';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Screen } from '../src/components/Screen';
import { WelcomeBanner } from '../src/components/WelcomeBanner';
import { font, radius, space, usePalette } from '../src/theme';

const destinations = [
  { href: '/login', label: 'Login', icon: 'login' },
  { href: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { href: '/profile', label: 'Profile', icon: 'profile' },
] as const;

export default function Welcome() {
  const palette = usePalette();
  return (
    <Screen>
      <WelcomeBanner />
      <View style={{ gap: space.md }}>
        <Text accessibilityRole="header" style={[styles.title, { color: palette.ink }]}>Explore the preview</Text>
        <View style={[styles.list, { borderColor: palette.line }]}>
          {destinations.map(({ href, label, icon }, index) => (
            <Link key={href} href={href} asChild>
              <Pressable
                accessibilityLabel={label + ' preview'}
                style={({ pressed }) => [styles.row, {
                  backgroundColor: pressed ? palette.soft : palette.card,
                  borderTopWidth: index ? StyleSheet.hairlineWidth : 0, borderColor: palette.line,
                }]}>
                <View style={[styles.icon, { backgroundColor: palette.soft }]}>
                  <Icon name={icon} color={palette.primary} size={21} />
                </View>
                <Text style={[styles.label, { color: palette.ink }]}>{label}</Text>
                <Icon name="next" color={palette.muted} size={20} />
              </Pressable>
            </Link>
          ))}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: font.bold, fontSize: 21, letterSpacing: -0.5 },
  list: { borderRadius: radius.card, overflow: 'hidden', borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg },
  icon: { padding: space.sm, borderRadius: radius.sm },
  label: { flex: 1, fontFamily: font.medium, fontSize: 17 },
});
