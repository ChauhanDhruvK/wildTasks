import { render, screen, fireEvent } from '@testing-library/react-native';
import { Directory } from '../src/features/management/Management';
import { ApiError } from '../src/api/errors';

const mockStore = { cacheDirectory: jest.fn(), projects: { evict: jest.fn() } };
let mockReady = true;
jest.mock('../src/database/DatabaseProvider', () => ({
  useDatabase: () => mockReady ? { status: 'ready', store: mockStore } : { status: 'error' },
}));
const actor = { type: 'admin' as const, userId: '11111111-1111-4111-8111-111111111111' };
const record = { projectId: '22222222-2222-4222-8222-222222222222', projectName: 'Fir',
  startDate: '2026-01-01', endDate: '2026-01-01', status: 'Hold' as const };
async function open() {
  const service = {
    list: jest.fn(async () => ({ items: [record], pagination: { page: 1, limit: 10, totalPages: 1, totalItems: 1 } })),
    get: jest.fn(async () => record), save: jest.fn(async () => record), remove: jest.fn(async () => record.projectId),
  };
  await render(<Directory actor={actor} resource="projects" service={service} />);
  await screen.findByText('Fir');
  return service;
}
beforeEach(() => {
  process.env.EXPO_PUBLIC_APP_ENV = 'staging';
  process.env.EXPO_PUBLIC_API_URL = 'https://stage.example.org/api';
  process.env.EXPO_PUBLIC_DIRECTORY_CACHE = 'synthetic';
  mockReady = true;
  jest.clearAllMocks();
});
afterEach(() => {
  process.env.EXPO_PUBLIC_APP_ENV = 'development';
  delete process.env.EXPO_PUBLIC_API_URL;
  delete process.env.EXPO_PUBLIC_DIRECTORY_CACHE;
});
it('updates the encrypted projection and evicts only after confirmed deletion', async () => {
  const service = await open();
  expect(mockStore.cacheDirectory).toHaveBeenCalledWith(actor.userId, [record]);
  await fireEvent.press(screen.getByLabelText('View Fir'));
  await fireEvent.press(screen.getByLabelText('Delete project'));
  service.remove.mockRejectedValueOnce(new ApiError('PROJECT_HAS_TASKS'));
  await fireEvent.press(screen.getByLabelText('Confirm deletion'));
  expect(mockStore.projects.evict).not.toHaveBeenCalled();
  service.list.mockResolvedValueOnce({ items: [], pagination: { page: 1, limit: 10, totalPages: 0, totalItems: 0 } });
  await fireEvent.press(screen.getByLabelText('Confirm deletion'));
  expect(mockStore.projects.evict).toHaveBeenCalledWith(record.projectId);
});
it.each(['production', 'unavailable', 'disabled'])('keeps %s storage online-only', async mode => {
  if (mode === 'production') process.env.EXPO_PUBLIC_APP_ENV = mode;
  if (mode === 'unavailable') mockReady = false;
  if (mode === 'disabled') delete process.env.EXPO_PUBLIC_DIRECTORY_CACHE;
  await open();
  expect(mockStore.cacheDirectory).not.toHaveBeenCalled();
  expect(screen.getByText(/Online only/)).toBeTruthy();
});
