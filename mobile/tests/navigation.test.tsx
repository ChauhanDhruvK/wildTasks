import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

const routes = './app';

it('keeps the branded welcome, date, aim and preview disclosure', async () => {
  await renderRouter(routes);
  expect(screen.getByRole('header', { name: 'Welcome to wildTasks' })).toBeTruthy();
  expect(screen.getByText(new Date().toLocaleDateString('en-US', { dateStyle: 'full' }))).toBeTruthy();
  expect(screen.getByText('Manage forest projects, coordinate your team, and track field observations in one place.')).toBeTruthy();
  expect(screen.getByText(/Not configured/)).toBeTruthy();
});

it('recovers from an unknown path', async () => {
  await renderRouter(routes, { initialUrl: '/not-a-route' });
  expect(screen.getByText('Page not found')).toBeTruthy();
  await fireEvent.press(screen.getByText('Back to welcome'));
  expect(screen).toHavePathname('/');
});

it('offers only the two public actions', async () => {
  await renderRouter(routes);
  expect(screen.getByText('Get started')).toBeTruthy();
  expect(screen.getAllByRole('button')).toHaveLength(2);
  expect(screen.getByRole('button', { name: 'Login' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Registration' })).toBeTruthy();
  expect(screen.queryByText(/Explore the preview|Dashboard|Profile/)).toBeNull();
});

it.each([
  ['Login', '/login', 'Welcome back'],
  ['Registration', '/register', 'Create account'],
])('opens %s and returns home', async (name, path, title) => {
  await renderRouter(routes);
  await fireEvent.press(screen.getByRole('button', { name }));
  expect(screen).toHavePathname(path);
  expect(screen.getByRole('header', { name: title })).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Back to welcome'));
  expect(screen).toHavePathname('/');
});

it.each(['/projects', '/users', '/dashboard', '/profile', '/(app)/profile', '/dashboard?preview=1'])(
  'redirects private link %s before showing private content', async initialUrl => {
    await renderRouter(routes, { initialUrl });
    expect(screen).toHavePathname('/');
    expect(screen.getByText('Get started')).toBeTruthy();
    expect(screen.queryByText(/Dashboard preview|Profile preview/)).toBeNull();
  },
);

it('switches forms without retaining credentials or growing the back stack', async () => {
  await renderRouter(routes);
  await fireEvent.press(screen.getByText('Login'));
  await fireEvent.changeText(screen.getByLabelText('Password'), 'test input');
  await fireEvent.press(screen.getByText('Registration'));
  expect(screen).toHavePathname('/register');
  expect(screen.getByLabelText('Password').props.value).toBe('');
  await fireEvent.press(screen.getByText('Login'));
  expect(screen).toHavePathname('/login');
  await fireEvent.press(screen.getByLabelText('Back to welcome'));
  expect(screen).toHavePathname('/');
});
