import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
const routes = './app';

it('keeps the branded welcome, date, aim and preview disclosure', async () => {
  await renderRouter(routes);
  expect(screen.getByRole('header', { name: 'Welcome to wildTasks' })).toBeTruthy();
  expect(screen.getByText(new Date().toLocaleDateString('en-US', { dateStyle: 'full' }))).toBeTruthy();
  expect(screen.getByText('Manage forest projects, coordinate your team, and track field observations in one place.')).toBeTruthy();
  expect(screen.getByText(/No server connection/)).toBeTruthy();
});

it.each(['Login', 'Dashboard', 'Profile'])('opens the %s placeholder and returns home', async name => {
  await renderRouter(routes);
  await fireEvent.press(screen.getByLabelText(name + ' preview'));
  expect(screen).toHavePathname('/' + name.toLowerCase());
  expect(screen.getByRole('header', { name: name + ' preview' })).toBeTruthy();
  await fireEvent.press(screen.getByText('Back to welcome'));
  expect(screen).toHavePathname('/');
});

it('recovers from an unknown path', async () => {
  await renderRouter(routes, { initialUrl: '/not-a-route' });
  expect(screen.getByText('Page not found')).toBeTruthy();
  await fireEvent.press(screen.getByText('Back to welcome'));
  expect(screen).toHavePathname('/');
});
