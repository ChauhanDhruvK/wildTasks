import { SymbolView, type SymbolViewProps } from 'expo-symbols';

const icons = {
  calendar: { ios: 'calendar', android: 'calendar_today' },
  login: { ios: 'person.badge.key', android: 'login' },
  dashboard: { ios: 'square.grid.2x2', android: 'dashboard' },
  profile: { ios: 'person', android: 'person' },
  missing: { ios: 'questionmark.circle', android: 'help' },
  next: { ios: 'chevron.right', android: 'chevron_right' },
  back: { ios: 'arrow.left', android: 'arrow_back' },
} satisfies Record<string, SymbolViewProps['name']>;

export type IconName = keyof typeof icons;

export function Icon({ name, color, size }: { name: IconName; color: string; size: number }) {
  return <SymbolView accessible={false} name={icons[name]} tintColor={color} size={size} />;
}
