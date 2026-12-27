import { useEffect, useRef, useState } from 'react';
import { AppState, Text } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../../auth/AuthProvider';
import { authError } from '../../api/auth';
import { ActionButton } from '../../components/ActionButton';
import { Screen } from '../../components/Screen';
import { font, usePalette } from '../../theme';
import { FormInput, type InputHandle, ValidationMessage } from './FormInput';
import { strong, passwordHint } from './validation';

const empty = { email: '', code: '', password: '', confirm: '' };
export function Recovery({ reset = false }: { reset?: boolean }) {
  const { api } = useAuth();
  const colors = usePalette();
  const [fields, set] = useState(empty);
  const [message, show] = useState('');
  const [busy, wait] = useState(false);
  const lock = useRef(false);
  const inputs = useRef<(InputHandle | null)[]>([]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => { if (state !== 'active') set(empty); });
    return () => listener.remove();
  }, []);
  async function submit() {
    if (!api || lock.current) return;
    const email = fields.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return show('Enter a valid email address.');
    if (reset && !fields.code.trim()) return show('Enter your reset code.');
    if (reset && !strong(fields.password)) return show(passwordHint);
    if (reset && fields.password !== fields.confirm) return show('Passwords do not match.');
    lock.current = true;
    wait(true);
    try {
      if (reset) await api.finish('reset', { ...fields, email, code: fields.code.trim() });
      else await api.code('forgot', email);
      show(reset ? 'Password changed. Sign in again.' : 'If eligible, check your email. Google users should use Google account recovery.');
    } catch (error) { show(authError(error)); }
    finally { set(empty); lock.current = false; wait(false); }
  }
  const title = reset ? 'Reset password' : 'Forgot password';
  const labels = { email: 'Email address', code: 'Reset code', password: 'New password', confirm: 'Confirm password' };
  const keys = (Object.keys(labels) as (keyof typeof labels)[]).slice(0, reset ? 4 : 1);
  return <Screen back>
    <Text accessibilityRole="header" style={{ color: colors.ink, fontFamily: font.bold, fontSize: 26 }}>{title}</Text>
    {keys.map((key, index) => <FormInput key={key} label={labels[key]} kind={index ? 'password' : 'email'}
      inputRef={node => { inputs.current[index] = node; }} value={fields[key]}
      onChange={value => set(previous => ({ ...previous, [key]: value }))}
      onNext={index < keys.length - 1 ? () => inputs.current[index + 1]?.focus() : undefined} onDone={submit} />)}
    <ValidationMessage message={api ? message : 'Recovery unavailable in this preview. No email was sent.'} />
    <ActionButton label={busy ? 'Please wait…' : reset ? title : 'Request reset code'} disabled={!api || busy} onPress={submit} />
    {!reset && <ActionButton outlined label="Enter reset code" onPress={() => router.push('/reset-password')} />}
    <ActionButton outlined label="Login" onPress={() => router.replace('/login')} />
  </Screen>;
}
