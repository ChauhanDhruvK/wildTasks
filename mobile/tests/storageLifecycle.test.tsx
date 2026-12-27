import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { DatabaseProvider, useDatabase } from '../src/database/DatabaseProvider';
import { openAccount } from '../src/database/connection';
import type { LocalStore } from '../src/database/repositories';
import type { Account } from '../src/database/types';

let mockUser: Account | undefined;
jest.mock('../src/auth/AuthProvider', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../src/database/connection', () => ({ openAccount: jest.fn() }));

function Status() {
  return <Text>{useDatabase().status}</Text>;
}
function view() {
  return <DatabaseProvider><Status /></DatabaseProvider>;
}

it('locks on logout, closes on switching accounts and retries safely without showing internal errors', async () => {
  const first = { close: jest.fn(async () => {}) };
  const second = { close: jest.fn(async () => {}) };
  const open = jest.mocked(openAccount);
  open.mockRejectedValueOnce(new Error('sensitive detail'))
    .mockResolvedValueOnce(first as unknown as LocalStore)
    .mockResolvedValueOnce(second as unknown as LocalStore);
  const ui = await render(view());
  expect(screen.getByText('locked')).toBeTruthy();
  expect(open).not.toHaveBeenCalled();
  mockUser = { userId: 'member', type: 'user' };
  await ui.rerender(view());
  expect(await screen.findByText('error')).toBeTruthy();
  expect(screen.queryByText(/sensitive detail/)).toBeNull();
  await fireEvent.press(screen.getByText('Retry storage'));
  expect(await screen.findByText('ready')).toBeTruthy();
  mockUser = { userId: 'other', type: 'admin' };
  await ui.rerender(view());
  expect(first.close).toHaveBeenCalledTimes(1);
  expect(await screen.findByText('ready')).toBeTruthy();
  mockUser = undefined;
  await ui.rerender(view());
  expect(second.close).toHaveBeenCalledTimes(1);
  expect(screen.getByText('locked')).toBeTruthy();
});
