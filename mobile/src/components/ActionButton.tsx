import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, font, radius, space, usePalette } from '../theme';
import { Icon, type IconName } from './Icon';

type Props = {
  label: string;
  icon?: IconName;
  outlined?: boolean;
  disabled?: boolean;
  onPress: () => void;
};

export function ActionButton({ label, icon, outlined, disabled, onPress }: Props) {
  const palette = usePalette();
  const color = outlined ? palette.primary : '#ffffff';
  return (
    <Pressable disabled={disabled} accessibilityState={{ disabled }} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.button, {
        backgroundColor: outlined ? palette.card : colors.light.primary,
        borderColor: outlined ? palette.primary : colors.light.primary,
        opacity: disabled || pressed ? 0.75 : 1,
      }]}>
      {icon && <Icon name={icon} color={color} size={21} />}
      <Text style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: '100%', minHeight: 54, borderRadius: radius.sm, borderWidth: 1.5,
    paddingHorizontal: space.lg, paddingVertical: space.md, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: space.sm },
  label: { textAlign: 'center', includeFontPadding: false, fontSize: 17, fontFamily: font.bold, flexShrink: 1 },
});
