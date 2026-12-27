import { Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';
import { font, radius, space, usePalette } from '../../theme';
import { ValidationMessage } from '../auth/FormInput';
import { roleName, titleOf, type Entity } from './model';

export function Options({ label, value, options, select, disabled }: {
  label: string; value: string; options: Record<string, string>; select: (key: string) => void; disabled?: boolean;
}) {
  const c = usePalette();
  return <View style={{ gap: space.xs }}>
    <Text style={{ color: c.muted, fontFamily: font.medium }}>{label}</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
      {Object.entries(options).map(([key, text]) =>
        <Pressable key={key} accessibilityRole="radio" accessibilityLabel={label + ', ' + text}
          accessibilityState={{ checked: key === value, disabled }} disabled={disabled} onPress={() => select(key)}
          style={{ justifyContent: 'center', minHeight: 46, minWidth: 46, paddingHorizontal: 12,
            backgroundColor: value === key ? c.soft : c.card, borderRadius: radius.sm,
            borderWidth: 1, borderColor: value === key ? c.primary : c.line }}>
          <Text style={{ color: value === key ? c.primary : c.ink, fontFamily: font.medium }}>{text}</Text>
        </Pressable>)}
    </View>
  </View>;
}

export function Input({ label, error, ...props }: TextInputProps & { label: string; error?: string }) {
  const c = usePalette();
  return <View style={{ gap: space.xs }}>
    <Text style={{ color: c.ink, fontFamily: font.medium }}>{label}</Text>
    <TextInput accessibilityLabel={label} accessibilityHint={error} autoCorrect={false} autoCapitalize="none"
      placeholderTextColor={c.muted} style={{ backgroundColor: c.card, color: c.ink, fontFamily: font.regular,
        borderRadius: radius.sm, borderWidth: 1, borderColor: error ? c.error : c.input, minHeight: 50, padding: 12 }}
      {...props} />
    <ValidationMessage message={error} />
  </View>;
}

export function Summary({ row, detail = false }: { row: Entity; detail?: boolean }) {
  const c = usePalette();
  return <View style={{ gap: space.sm }}>
    <Text style={{ color: c.ink, fontFamily: font.bold, fontSize: 19 }}>{titleOf(row)}</Text>
    <Text style={{ color: c.primary, backgroundColor: c.soft, fontFamily: font.medium,
      paddingVertical: 5, paddingHorizontal: 10, alignSelf: 'flex-start', borderRadius: radius.sm }}>
      {'status' in row ? row.status : roleName(row.type) + (row.isActive ? ' · Active' : ' · Inactive')}
    </Text>
    {'projectId' in row ? <>
      <Text style={{ color: c.muted, fontFamily: font.regular }}>Start {row.startDate}   ·   End {row.endDate}</Text>
      {detail && <Text selectable style={{ color: c.ink }}>Project ID  {row.projectId}</Text>}
    </> : <>
      <Text style={{ color: c.muted, fontFamily: font.regular }}>{row.mobile}</Text>
      {detail && <Text selectable style={{ color: c.ink }}>User ID  {row.userId}</Text>}
      {detail && row.lastLoginAt && <Text style={{ color: c.muted }}>Last login {new Date(row.lastLoginAt).toLocaleString()}</Text>}
    </>}
  </View>;
}
