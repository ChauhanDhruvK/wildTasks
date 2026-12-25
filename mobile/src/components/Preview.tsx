import { Link } from 'expo-router';
import { Icon, type IconName } from './Icon';
import { Pressable, Text, View } from 'react-native';
import { font, radius, space, usePalette } from '../theme';
import { Screen } from './Screen';

type Props = { title: string; description: string; icon: IconName };

export function Preview({ title, description, icon }: Props) {
  const palette = usePalette();
  return (
    <Screen>
      <View style={{ padding: space.xl, borderRadius: radius.card, gap: space.lg,
        backgroundColor: palette.card, borderWidth: 1, borderColor: palette.line }}>
        <Icon name={icon} color={palette.primary} size={36} />
        <Text accessibilityRole="header" style={{ fontSize: 28, color: palette.ink, fontFamily: font.bold }}>
          {title}
        </Text>
        <Text style={{ fontSize: 17, lineHeight: 25, color: palette.muted, fontFamily: font.regular }}>
          {description}
        </Text>
        <Link href="/" dismissTo asChild>
          <Pressable style={({ pressed }) => ({
            flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48,
            opacity: pressed ? 0.65 : 1,
          })}>
            <Icon name="back" color={palette.primary} size={20} />
            <Text style={{ color: palette.primary, fontSize: 16, fontFamily: font.bold, flexShrink: 1 }}>
              Back to welcome
            </Text>
          </Pressable>
        </Link>
      </View>
    </Screen>
  );
}
