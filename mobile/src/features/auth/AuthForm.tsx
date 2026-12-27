import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { authError } from '../../api/auth';
import { router } from 'expo-router';
import { AppState, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../components/ActionButton';
import { Icon } from '../../components/Icon';
import { Screen } from '../../components/Screen';
import { colors, font, radius, space, usePalette } from '../../theme';
import { FormInput, type InputHandle, ValidationMessage } from './FormInput';
import { validate, type Fields, type Mode } from './validation';

const empty = { name: '', email: '', password: '', confirm: '' };

export function AuthForm({ mode }: { mode: Mode }) {
  const { api, login, notice: sessionNotice } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const register = mode === 'register';
  const palette = usePalette();
  const [fields, setFields] = useState<Fields>(empty);
  const [checked, setChecked] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [attempted, setAttempted] = useState(false);
  const [notice, setNotice] = useState('');
  const inputs = useRef<Partial<Record<keyof Fields, InputHandle | null>>>({});
  const errors = attempted ? validate(mode, fields, checked, !!api) : {};

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        setFields(empty);
        setCode('');
        setResetKey(key => key + 1);
        setAttempted(false);
        setChecked(false);
        setNotice('');
      }
    });
    return () => subscription.remove();
  }, []);

  function explain(message: string) {
    Keyboard.dismiss();
    setNotice(message);
    setAttempted(false);
    setFields(current => ({ ...current, password: '', confirm: '' }));
  }

  async function run(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setNotice('');
    Keyboard.dismiss();
    try { await action(); }
    catch (error) { explain(authError(error)); }
    finally { pending.current = false; setBusy(false); }
  }

  const email = fields.email.trim().toLowerCase();
  function submit() {
    setNotice('');
    setAttempted(true);
    const issues = validate(mode, fields, checked, !!api);
    for (const key of ['name', 'email', 'password', 'confirm'] as const) {
      if (issues[key]) {
        inputs.current[key]?.focus();
        return;
      }
    }
    if (issues.terms) {
      Keyboard.dismiss();
      return;
    }
    if (api) {
      if (!register) return void run(() => login(() => api.login(email, fields.password, checked), checked));
      if (!code.trim()) return setNotice('Request and enter your invitation code.');
      return void run(async () => {
        await api.finish('register', { email, name: fields.name.trim(), password: fields.password,
          confirm: fields.confirm, terms: checked, code: code.trim() });
        setCode('');
        explain('Account verified. Sign in with your email and password.');
      });
    }
    explain(register
      ? 'Preview only. No account was created.'
      : 'Preview only. You have not signed in.');
  }

  function field(key: keyof Fields, label: string, next?: keyof Fields) {
    return <FormInput key={key + resetKey} label={label} kind={key === 'confirm' ? 'password' : key}
      value={fields[key]} error={errors[key]} inputRef={node => { inputs.current[key] = node; }}
      onChange={text => {
        setNotice('');
        setFields(current => ({ ...current, [key]: text }));
      }}
      onNext={next ? () => inputs.current[next]?.focus() : undefined} onDone={submit} />;
  }

  const link = [styles.link, { color: palette.primary }];
  return (
    <Screen back>
      <View style={{ gap: space.sm }}>
        <Text accessibilityRole="header" style={[styles.heading, { color: palette.ink }]}>
          {register ? 'Create account' : 'Welcome back'}
        </Text>
        <Text style={[styles.info, { color: palette.muted }]}>
          {api ? (register ? 'Only approved members can enroll. Request your code before entering a password.'
            : 'Use your approved wildTasks account.') :
            'Preview only. Use fictional details and a test password. Nothing is sent or saved.'}
        </Text>
      </View>
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.line }]}>
        {register && field('name', 'Full name', 'email')}
        {field('email', 'Email address', 'password')}
        {api && register && <>
          <ActionButton outlined label="Request invitation code" disabled={busy} onPress={() => {
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setNotice('Enter a valid email address.');
            void run(async () => {
              await api.code('invitation', email);
              setNotice('If eligible, check your email for an invitation code.');
            });
          }} />
          <FormInput label="Invitation code" kind="password" value={code} onChange={setCode}
            inputRef={null} onNext={() => inputs.current.password?.focus()} />
        </>}
        {field('password', 'Password', register ? 'confirm' : undefined)}
        {register && field('confirm', 'Confirm password')}
        <View>
          <View style={styles.row}>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }}
              onPress={() => { setChecked(!checked); setNotice(''); }} style={styles.choice}>
              <View style={[styles.box, { borderColor: checked ? colors.light.primary : palette.input,
                backgroundColor: checked ? colors.light.primary : palette.card }]}>
                {checked && <Icon name="check" color="#ffffff" size={16} />}
              </View>
              <Text style={[styles.info, { color: palette.ink, flexShrink: 1 }]}>
                {register ? api ? 'I acknowledge the Terms and Privacy Policy.' : 'I acknowledge the Terms and Privacy Policy (preview only).' : 'Remember me'}
              </Text>
            </Pressable>
            {!register && (
              <Pressable accessibilityRole="button" style={styles.tap}
                onPress={() => api ? router.push('/forgot-password') : explain('Password reset is unavailable in this preview. No email was sent.')}>
                <Text style={link}>Forgot password?</Text>
              </Pressable>
            )}
          </View>
          <ValidationMessage message={errors.terms} />
        </View>
        <ActionButton icon={register ? 'register' : 'login'} label={register ? 'Registration' : 'Login'}
          disabled={busy} onPress={submit} />
        <ActionButton outlined label="Continue with Google"
          disabled={busy} onPress={() => api ? void run(() => login(() => api.google(!register && checked), !register && checked))
            : explain('Google sign-in is unavailable in this preview.')} />
        {busy && <Text accessibilityRole="progressbar" style={link}>Please wait…</Text>}
        <ValidationMessage message={sessionNotice} />
        {!!notice && <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
          style={[styles.notice, { color: palette.forest, backgroundColor: palette.soft }]}>{notice}</Text>}
      </View>
      <View style={[styles.row, { justifyContent: 'center' }]}>
        <Text style={[styles.info, { color: palette.muted }]}>
          {register ? 'Already have an account?' : 'New to wildTasks?'}
        </Text>
        <Pressable accessibilityRole="link" style={styles.tap}
          onPress={() => router.replace(register ? '/login' : '/register')}>
          <Text style={link}>{register ? 'Login' : 'Registration'}</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 30, letterSpacing: -0.8, fontFamily: font.bold },
  info: { fontSize: 15, lineHeight: 22, fontFamily: font.regular },
  card: { gap: space.md, borderRadius: radius.card, padding: space.lg, borderWidth: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
    columnGap: space.sm },
  choice: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48, maxWidth: '100%' },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, justifyContent: 'center', alignItems: 'center' },
  tap: { minHeight: 48, justifyContent: 'center', minWidth: 48, maxWidth: '100%' },
  link: { fontFamily: font.bold, fontSize: 15 },
  notice: { padding: space.md, borderRadius: radius.sm, fontFamily: font.medium, fontSize: 15 },
});
