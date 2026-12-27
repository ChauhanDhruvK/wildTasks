import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ApiError, httpError } from '../src/api/errors';
import { Directory } from '../src/features/management/Management';
import { decode, fields, initialQuery, parameters, validate, type Entity, type Resource } from '../src/features/management/model';
import { management } from '../src/features/management/service';

const admin = { type: 'admin' as const, userId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' };
const member = { type: 'user' as const, userId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  email: 'member@example.org', mobile: '+0012345678', isActive: true };
const project = { projectId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', projectName: 'Pine',
  status: 'Hold' as const, startDate: '2026-01-02', endDate: '2026-01-02' };
function page(...items: Entity[]) {
  return { items, pagination: { page: 1, limit: 10, totalItems: items.length, totalPages: items.length ? 1 : 0 } };
}
const press = (label: string) => fireEvent.press(screen.getByLabelText(label));
const change = (label: string, value: string) => fireEvent.changeText(screen.getByLabelText(label), value);
async function display(resource: Resource = 'projects', actor = admin as { type: 'user' | 'admin'; userId: string }) {
  const row = resource === 'projects' ? project : member;
  const service = {
    list: jest.fn(async () => page(row)), get: jest.fn(async (): Promise<Entity> => row),
    save: jest.fn(async () => row), remove: jest.fn(async () => 'deleted'),
  };
  await render(<Directory service={service} resource={resource} actor={actor} />);
  await screen.findByText(resource === 'projects' ? 'Pine' : member.email);
  return service;
}
afterEach(() => {
  jest.restoreAllMocks();
  delete process.env.EXPO_PUBLIC_API_URL;
});

it('debounces project search, filters and sorts before clearing', async () => {
  const { list } = await display();
  await change('Search projects', 'P');
  await change('Search projects', 'Pin');
  expect(list).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
  await press('Filter and sort');
  await press('Filter status, Hold');
  await press('Sort by, End date');
  await press('Direction, Descending');
  await press('Per page, 25');
  expect(list).toHaveBeenLastCalledWith(expect.objectContaining({
    page: 1, search: 'Pin', filter: 'Hold', sort: 'endDate', descending: true, limit: 25,
  }), expect.anything());
  await press('Clear all');
  expect(list).toHaveBeenLastCalledWith(initialQuery('projects'), expect.anything());
});

it('paginates, cancels superseded reads and ignores late results', async () => {
  const { list } = await display();
  list.mockResolvedValueOnce({ items: [project], pagination: { page: 1, limit: 10, totalItems: 11, totalPages: 2 } });
  await press('Refresh');
  let finish!: (value: ReturnType<typeof page>) => void;
  list.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await press('Next');
  expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }), expect.anything());
  const [, signal] = list.mock.calls.at(-1) as unknown as [unknown, AbortSignal];
  await press('Clear all');
  expect(signal.aborted).toBe(true);
  finish(page({ ...project, projectName: 'Stale' }));
  expect(await screen.findByText('Pine')).toBeTruthy();
  expect(screen.queryByText('Stale')).toBeNull();
});

it('shows project details without actions for members', async () => {
  const service = await display('projects', member);
  expect(screen.queryByText('New project')).toBeNull();
  await press('View Pine');
  expect(service.get).toHaveBeenCalledWith(project.projectId, expect.anything());
  expect(await screen.findByText(/Project ID/)).toBeTruthy();
  expect(screen.queryByText('Edit project')).toBeNull();
  expect(screen.queryByText('Delete project')).toBeNull();
});

it('requires valid dates and a name, accepts same-day creation and refreshes', async () => {
  const service = await display();
  await press('New project');
  await press('Create project');
  expect(screen.getByText(/Enter a name/)).toBeTruthy();
  await change('Project name', 'Fir');
  await change('Start date', '2026-01-02');
  await change('End date', '2026-01-01');
  await press('Create project');
  expect(screen.getByText(/on or after/)).toBeTruthy();
  expect(service.save).not.toHaveBeenCalled();
  await change('End date', '2026-01-02');
  await press('Create project');
  expect(await screen.findByText('Project created successfully.')).toBeTruthy();
  expect(service.list).toHaveBeenCalledTimes(2);
});

it('reloads for edit, skips unchanged values and preserves input on a date conflict', async () => {
  const service = await display();
  await press('View Pine');
  await press('Edit project');
  expect(service.get).toHaveBeenCalledTimes(2);
  await press('Save changes');
  expect(screen.getByText('No changes to save.')).toBeTruthy();
  expect(service.save).not.toHaveBeenCalled();
  await change('End date', '2026-01-03');
  service.save.mockRejectedValueOnce(new ApiError('PROJECT_DATE_CONFLICT'));
  await press('Save changes');
  expect(screen.getByText(/exclude an existing task/)).toBeTruthy();
  expect(screen.getByDisplayValue('2026-01-03')).toBeTruthy();
  await press('Save changes');
  expect(screen.getByText('Project updated successfully.')).toBeTruthy();
});

it('requires named confirmation and handles related tasks before confirmed deletion', async () => {
  const service = await display();
  await press('View Pine');
  await press('Delete project');
  expect(screen.getByText(/Delete “Pine”/)).toBeTruthy();
  await press('Cancel');
  expect(service.remove).not.toHaveBeenCalled();
  await press('View Pine');
  await press('Delete project');
  service.remove.mockRejectedValueOnce(new ApiError('PROJECT_HAS_TASKS'));
  await press('Confirm deletion');
  expect(screen.getByText(/This project has tasks/)).toBeTruthy();
  expect(service.list).toHaveBeenCalledTimes(1);
  service.list.mockResolvedValueOnce(page());
  await press('Confirm deletion');
  expect(await screen.findByText('No projects yet')).toBeTruthy();
});

it('shows previous admin projects only on a same-query network failure and retries', async () => {
  const { list } = await display();
  list.mockRejectedValueOnce(new ApiError('NETWORK'));
  await press('Refresh');
  expect(screen.getByText(/Previous results/)).toBeTruthy();
  await press('Retry');
  expect(screen.queryByText(/Previous results/)).toBeNull();
  list.mockRejectedValueOnce(new ApiError('FORBIDDEN'));
  await press('Refresh');
  expect(screen.queryByText('Pine')).toBeNull();
});

it('filters by role, searches mobile strings and opens authorized user details', async () => {
  const { list } = await display('users');
  await press('Filter and sort');
  await press('Filter role, User');
  await change('Search email or mobile', '0012');
  await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ filter: 'user', search: '0012' }), expect.anything()));
  await press('View ' + member.email);
  expect(screen.getByText(/User ID/)).toBeTruthy();
  await press('Edit user');
  await press('Role, Admin');
  await press('Account, Inactive');
  await press('Save changes');
  expect(screen.getByText('User updated successfully.')).toBeTruthy();
});

it('blocks duplicate submits and keeps a duplicate email editable', async () => {
  const service = await display('users');
  await press('New user');
  await change('Email address', member.email);
  await change('Mobile number', member.mobile);
  let reject!: (reason: unknown) => void;
  service.save.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
  await press('Create user');
  await press('Submitting…');
  expect(service.save).toHaveBeenCalledTimes(1);
  await act(async () => reject(new ApiError('DUPLICATE_EMAIL')));
  await waitFor(() => expect(screen.getByDisplayValue(member.email)).toBeTruthy());
  expect(await screen.findByText(/already in use/)).toBeTruthy();
});

function client(actor: typeof admin | typeof member = admin) {
  process.env.EXPO_PUBLIC_API_URL = 'https://isolated.example.org/api';
  return management(actor, async (_read, operation) => operation('t'.repeat(43)));
}
function reply(data: unknown, status = 200) {
  return { ok: status < 400, status, text: async () => JSON.stringify({ success: status < 400, message: 'ok', data }) } as Response;
}
it('uses the authenticated API with server paging, filters and matching IDs', async () => {
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValueOnce(reply(page(project))).mockResolvedValueOnce(reply(project));
  const projects = client()('projects');
  const query = { ...initialQuery('projects'), filter: 'Hold', search: 'Pin', descending: true };
  expect(await projects.list(query, new AbortController().signal)).toEqual(page(project));
  expect(String(fetch.mock.calls[0]?.[0])).toContain('projects?page=1&limit=10&sortBy=projectName&sortOrder=desc&search=Pin&status=Hold');
  expect(fetch.mock.calls[0]?.[1]).toMatchObject({ credentials: 'omit', headers: { Authorization: 'Bearer ' + 't'.repeat(43) } });
  await expect(projects.get(admin.userId, new AbortController().signal)).rejects.toMatchObject({ kind: 'INVALID' });
  expect(parameters('users', { ...initialQuery('users'), filter: 'user' })).toMatchObject({ type: 'user', sortBy: 'email' });
});
it('sends only changed fields on edit and never supplies a creation ID', async () => {
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValueOnce(reply(project)).mockResolvedValueOnce(reply(member))
    .mockResolvedValueOnce(reply(member));
  await client()('projects').save({ ...fields(project), projectName: ' Cedar ' }, project);
  await client()('users').save({ ...fields(member), type: 'admin' }, member);
  await client()('users').save({ ...fields(member), email: ' MEMBER@example.org ' });
  expect(fetch.mock.calls.map(([, init]) => JSON.parse(String(init?.body)))).toEqual([
    { projectName: 'Cedar' }, { type: 'admin' }, { email: member.email, type: 'user', mobile: member.mobile, isActive: true },
  ]);
});
it('rejects self changes, regular user writes and unauthorized directory reads before fetch', async () => {
  const fetch = jest.spyOn(global, 'fetch');
  expect(() => client(member)('users')).toThrow(ApiError);
  await expect(client(member)('projects').save(fields(project))).rejects.toMatchObject({ kind: 'FORBIDDEN' });
  await expect(client()('users').remove(admin.userId)).rejects.toMatchObject({ kind: 'FORBIDDEN' });
  await expect(client()('users').save(fields(member), { ...member, ...admin })).rejects.toMatchObject({ kind: 'FORBIDDEN' });
  expect(fetch).not.toHaveBeenCalled();
});
it('strips unapproved account properties and enforces changed-only validation', () => {
  expect(decode('users', { ...member, googleSub: 'drop', password: 'drop', refreshToken: 'drop' })).toEqual(member);
  expect(validate('users', { ...fields(), email: 'bad', mobile: '000' }).errors).toMatchObject({
    email: expect.any(String), mobile: expect.any(String),
  });
  expect(validate('projects', { ...fields(project), projectName: 'a'.repeat(151), startDate: '2026-02-29' }).errors)
    .toMatchObject({ projectName: expect.any(String), startDate: expect.any(String) });
  expect(validate('users', fields(member), member).changes).toEqual({});
});
it('never replays uncertain writes or accepts wrong deletion IDs', async () => {
  const fetch = jest.spyOn(global, 'fetch').mockRejectedValueOnce(new Error('private'))
    .mockResolvedValueOnce(reply({ id: member.userId, deleted: true }));
  const projects = client()('projects');
  await expect(projects.save(fields(project))).rejects.toMatchObject({ kind: 'UNCERTAIN' });
  await expect(projects.remove(project.projectId)).rejects.toMatchObject({ kind: 'UNCERTAIN' });
  expect(fetch).toHaveBeenCalledTimes(2);
});
it.each(['LAST_ADMIN','IDENTITY_LOCKED','USER_ASSIGNED_TO_TASKS','USER_HAS_LOGS','PROJECT_DATE_CONFLICT','PROJECT_HAS_TASKS','DUPLICATE_EMAIL'])(
  'recognizes %s without displaying provider messages', code => {
    const error = httpError(409, { code, message: 'secret' });
    expect(error.kind).toBe(code);
    expect(error.message).not.toMatch(/secret/);
  });
it('handles readonly staging and server validation fields', () => {
  expect(httpError(403, { code: 'DATABASE_READ_ONLY' }).kind).toBe('READ_ONLY');
  expect(httpError(400, { code: 'VALIDATION_ERROR', errors: [{ field: 'email' }] }).fields).toEqual(['email']);
});

it('withholds self-administration and deletes only after explicit confirmation for another account', async () => {
  const service = await display('users');
  await press('View ' + member.email);
  await press('Delete user');
  expect(screen.getByText(/Delete “member@example.org”/)).toBeTruthy();
  service.remove.mockRejectedValueOnce(new ApiError('USER_HAS_LOGS'));
  await press('Confirm deletion');
  expect(screen.getByText(/owns field logs/)).toBeTruthy();
  await press('Cancel');
  const self = { ...member, ...admin };
  service.get.mockResolvedValueOnce(self);
  service.list.mockResolvedValueOnce(page(self));
  await press('Refresh');
  await press('View ' + member.email);
  expect(screen.queryByText('Edit user')).toBeNull();
  expect(screen.queryByText('Delete user')).toBeNull();
});
it('blocks uncertain resubmission and keeps a verification notice after dismissal', async () => {
  const service = await display('projects');
  await press('View Pine');
  await press('Edit project');
  await change('Project name', 'Maple');
  service.save.mockRejectedValueOnce(new ApiError('UNCERTAIN'));
  await press('Save changes');
  await press('Save changes');
  expect(service.save).toHaveBeenCalledTimes(1);
  await press('Cancel');
  expect(screen.getByText(/may have succeeded/)).toBeTruthy();
});
it('removes a missing record from view and offers a detail retry', async () => {
  const service = await display();
  service.get.mockRejectedValueOnce(new ApiError('NOT_FOUND'));
  service.list.mockResolvedValueOnce(page());
  await press('View Pine');
  expect(screen.queryByText('Pine')).toBeNull();
  await press('Retry details');
  expect(await screen.findByText(/Project ID/)).toBeTruthy();
});
it('reports no matching results and clears a user page on network failure', async () => {
  const service = await display('users');
  service.list.mockResolvedValueOnce(page());
  await press('Filter and sort');
  await press('Filter role, Admin');
  expect(screen.getByText('No matching users')).toBeTruthy();
  await press('Clear all');
  service.list.mockRejectedValueOnce(new ApiError('NETWORK'));
  await press('Refresh');
  expect(screen.queryByText(member.email)).toBeNull();
  expect(screen.getByText('Retry')).toBeTruthy();
});
