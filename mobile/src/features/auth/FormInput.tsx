import { useState, type ComponentRef, type Ref } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Icon } from '../../components/Icon';
import { font, radius, space, usePalette } from '../../theme';

export function ValidationMessage({ message }: { message?: string }) {
  const palette = usePalette();
  if (!message) return null;
  return <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
    style={{ color: palette.error, fontFamily: font.medium }}>{message}</Text>;
}

export type InputHandle = ComponentRef<typeof TextInput>;

type Props = {
  label: string;
  value: string;
  error?: string;
  kind: 'name' | 'email' | 'password';
  inputRef: Ref<InputHandle>;
  onChange: (text: string) => void;
  onNext?: () => void;
  onDone?: () => void;
};

export function FormInput({ label, value, error, kind, inputRef, onChange, onNext, onDone }: Props) {
  const palette = usePalette();
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const secret = kind === 'password';
  const borderColor = error ? palette.error : focused ? palette.primary : palette.input;
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ color: palette.ink, fontFamily: font.medium, fontSize: 15 }}>{label}</Text>
      <View style={[styles.field, { borderColor, backgroundColor: palette.card }]}>
        <TextInput ref={inputRef} value={value} onChangeText={onChange}
          accessibilityLabel={label} accessibilityHint={error}
          autoCorrect={false} spellCheck={false} autoComplete="off" importantForAutofill="no"
          autoCapitalize={kind === 'name' ? 'words' : 'none'}
          keyboardType={kind === 'email' ? 'email-address' : 'default'}
          secureTextEntry={secret && !visible}
          returnKeyType={onNext ? 'next' : 'done'}
          submitBehavior={onNext ? 'submit' : 'blurAndSubmit'} onSubmitEditing={onNext ?? onDone}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          style={[styles.input, { color: palette.ink }]} />
        {secret && (
          <Pressable accessibilityRole="button" accessibilityLabel={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()}
            onPress={() => setVisible(current => !current)} style={styles.toggle}>
            <Icon name={visible ? 'hide' : 'show'} color={palette.primary} size={22} />
          </Pressable>
        )}
      </View>
      <ValidationMessage message={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: radius.sm },
  input: { flex: 1, minHeight: 50, paddingHorizontal: space.md, paddingVertical: space.sm,
    fontSize: 16, fontFamily: font.regular },
  toggle: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
