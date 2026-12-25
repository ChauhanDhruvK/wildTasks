import { AppState } from 'react-native';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

const open = (initialUrl: string) => renderRouter('./app', { initialUrl });
const input = (name: string) => screen.getByLabelText(name);
const fill = (name: string, value: string) => fireEvent.changeText(input(name), value);
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

it('shows login requirements, then validates the email format', async () => {
  await open('/login');
  await press('Login');
  expect(screen.getByText('Enter your email address.')).toBeTruthy();
  expect(screen.getByText('Enter a password.')).toBeTruthy();
  await fill('Email address', 'invalid');
  expect(screen.getByText('Enter a valid email address.')).toBeTruthy();
});

it('validates registration fields, acknowledgement and password confirmation', async () => {
  await open('/register');
  await fill('Full name', '  ');
  await press('Registration');
  for (const message of ['Enter your full name.', 'Enter your email address.', 'Enter a password.',
    'Confirm your password.', 'Check the preview acknowledgement.']) {
    expect(screen.getByText(message)).toBeTruthy();
  }
  await fill('Email address', 'example@');
  expect(screen.getByText('Enter a valid email address.')).toBeTruthy();
  await fill('Password', 'sample one');
  await fill('Confirm password', 'sample two');
  expect(screen.getByText('Passwords do not match.')).toBeTruthy();
  await fill('Confirm password', 'sample one');
  expect(screen.queryByText('Passwords do not match.')).toBeNull();
});

it('reveals each password independently and can hide it again', async () => {
  await open('/register');
  expect(input('Password').props.secureTextEntry).toBe(true);
  await press('Show password');
  expect(input('Password').props.secureTextEntry).toBe(false);
  expect(input('Confirm password').props.secureTextEntry).toBe(true);
  await press('Hide password');
  await press('Show confirm password');
  expect(input('Password').props.secureTextEntry).toBe(true);
  expect(input('Confirm password').props.secureTextEntry).toBe(false);
  await press('Hide confirm password');
  expect(input('Confirm password').props.secureTextEntry).toBe(true);
});

it.each(['/login', '/register'])('keeps %s local even with valid input', async path => {
  await open(path);
  const send = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected network call'));
  try {
    const register = path === '/register';
    expect(screen.getByText(/Use fictional details/)).toBeTruthy();
    if (register) {
      await fill('Full name', 'Test Person');
      await fill('Confirm password', 'sample input');
      expect(screen.queryByText(/admin/i)).toBeNull();
    }
    await fill('Email address', 'person@example.org');
    await fill('Password', 'sample input');
    await fireEvent.press(screen.getByRole('checkbox', { checked: false }));
    expect(screen.getByRole('checkbox', { checked: true })).toBeTruthy();
    await press(register ? 'Registration' : 'Login');
    expect(screen.getByText(register ? /No account was created/ : /You have not signed in/)).toBeTruthy();
    expect(input('Password').props.value).toBe('');
    if (register) expect(input('Confirm password').props.value).toBe('');
    await press('Continue with Google');
    expect(screen.getByText(/Google sign-in is unavailable/)).toBeTruthy();
    if (!register) {
      await press('Forgot password?');
      expect(screen.getByText(/No email was sent/)).toBeTruthy();
    }
    expect(screen).toHavePathname(path);
    expect(send).not.toHaveBeenCalled();
  } finally {
    send.mockRestore();
  }
});

it('clears the form and resets visibility on backgrounding', async () => {
  const events = jest.spyOn(AppState, 'addEventListener');
  try {
    await open('/login');
    await fill('Email address', 'test@example.org');
    await fill('Password', 'test input');
    await press('Show password');
    await fireEvent.press(screen.getByRole('checkbox'));
    await act(async () => {
      for (const [event, listener] of events.mock.calls) {
        if (event === 'change') listener('background');
      }
    });
    expect(input('Email address').props.value).toBe('');
    expect(input('Password').props.value).toBe('');
    expect(input('Password').props.secureTextEntry).toBe(true);
    expect(screen.getByRole('checkbox', { checked: false })).toBeTruthy();
  } finally {
    events.mockRestore();
  }
});
