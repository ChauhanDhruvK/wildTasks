import { MemoryRouter } from 'react-router-dom'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import BaseTasksPage from '../src/pages/TasksPage'
import asAdmin from './asAdmin'
const TasksPage = asAdmin(BaseTasksPage)
import { getAllTasks, getTaskById, deleteTask } from '../src/services/taskService'
import { id, task, project, nextProject, ada, ben, button, field, set, setup, start, page,
  success, failure, last, dialog } from './taskFixture'

it('loads the default task query and resolves projects, counts, types, statuses and progress', async () => {
  const { api } = await start({ tasks: [task, { ...task, taskId: id(9), taskName: 'Trail', userIds: [] }] })
  expect(last(api.tasks)).toMatchObject({ path: '/api/tasks', method: 'GET', cache: 'no-store',
    query: { page: '1', limit: '10', sortBy: 'taskName', sortOrder: 'asc' } })
  const table = within(screen.getByRole('table', { name: 'Tasks' }))
  for (const label of [task.taskName, '2 users', 'Trail', 'Unassigned']) expect(table.getByText(label)).toBeTruthy()
  for (const label of [task.taskType, task.taskStatus, task.taskFreq, project.projectName, '35%', '10 Feb 2028']) {
    expect(table.getAllByText(label)).toHaveLength(2)
  }
  for (const action of ['View', 'Edit', 'Delete']) expect(button(action + ' ' + task.taskName)).toBeTruthy()
  expect(api.projects).toHaveBeenCalledTimes(1)
  expect(api.users).toHaveBeenCalledTimes(1)
})

it('distinguishes an empty list from no matches and clears all criteria', async () => {
  const { user, api } = await start({ tasks: [] })
  expect(screen.getByText('No tasks yet')).toBeTruthy()
  expect(screen.queryByRole('navigation', { name: 'Pagination' })).toBeNull()
  await user.selectOptions(field('Filter by status'), 'Hold')
  expect(await screen.findByText('No matching tasks')).toBeTruthy()
  await user.click(button('Clear filters'))
  expect(await screen.findByText('No tasks yet')).toBeTruthy()
  expect(last(api.tasks).query.taskStatus).toBeUndefined()
})

it('debounces for 300 ms, clears search and ignores cancelled or stale task results', async () => {
  const { api, view } = await start()
  const pending = Promise.withResolvers()
  vi.useFakeTimers()
  api.tasks.mockReturnValueOnce(pending.promise)
  set('Search tasks', 'Bird')
  await act(async () => vi.advanceTimersByTimeAsync(299))
  expect(api.tasks).toHaveBeenCalledTimes(1)
  await act(async () => vi.advanceTimersByTimeAsync(1))
  const previous = last(api.tasks)
  expect(previous.query.search).toBe('Bird')
  set('Search tasks', '  survey ')
  expect(previous.signal.aborted).toBe(true)
  await act(async () => vi.advanceTimersByTimeAsync(300))
  expect(last(api.tasks).query.search).toBe('survey')
  await act(async () => pending.resolve(success(page([]))))
  expect(screen.getByText(task.taskName)).toBeTruthy()
  fireEvent.click(button('Clear search'))
  await act(async () => vi.advanceTimersByTimeAsync(1))
  expect(last(api.tasks).query.search).toBeUndefined()
  expect(document.activeElement).toBe(field('Search tasks'))
  api.tasks.mockReturnValueOnce(new Promise(() => {}))
  set('Search tasks', 'new')
  await act(async () => vi.advanceTimersByTimeAsync(300))
  view.unmount()
  expect(last(api.tasks).signal.aborted).toBe(true)
})

it('combines all filters including a zero bound and leaves selection queries out of paging requests', async () => {
  const { api, user } = await start()
  set('Search tasks', 'pond')
  await waitFor(() => expect(last(api.tasks).query.search).toBe('pond'))
  await user.selectOptions(field('Filter by project'), project.projectId)
  await user.selectOptions(field('Filter by frequency'), 'Monthly')
  await user.selectOptions(field('Filter by status'), 'In progress')
  await user.click(button('More filters'))
  set('Assigned user', ada.userId)
  set('Task type', '  Survey  ')
  set('Minimum %', '0')
  set('Maximum %', '80')
  await user.click(button('Apply filters'))
  expect(last(api.tasks).query).toEqual({
    search: 'pond', projectId: project.projectId, userId: ada.userId, taskStatus: 'In progress', taskFreq: 'Monthly',
    taskType: 'Survey', minPercentage: '0', maxPercentage: '80', sortBy: 'taskName', sortOrder: 'asc', page: '1', limit: '10',
  })
  await user.click(button('Clear filters'))
  expect(Object.keys(last(api.tasks).query).sort()).toEqual(['limit', 'page', 'sortBy', 'sortOrder'])
  expect(field('Search tasks').value).toBe('')
  expect(field('Minimum %').value).toBe('')
  expect(api.users).toHaveBeenCalledTimes(1)
  expect(api.projects).toHaveBeenCalledTimes(1)
})

it('rejects negative, high, fractional and reversed percentage filters before querying', async () => {
  const { api, user } = await start()
  await user.click(button('More filters'))
  for (const [min, max] of [['-1','80'],['25','101'],['0.5','75'],['70','50']]) {
    set('Minimum %', min)
    set('Maximum %', max)
    await user.click(button('Apply filters'))
    expect(screen.getByRole('alert')).toBeTruthy()
  }
  expect(api.tasks).toHaveBeenCalledTimes(1)
})

it('supports exactly the seven server sorts, toggles direction and resets paging on criteria changes', async () => {
  const { user, api } = await start()
  api.tasks.mockImplementation(({ query }) => success(page([task], {
    page: Number(query.page), limit: Number(query.limit), totalItems: 51,
  })))
  const sort = field('Sort by')
  expect([...sort.options].map(option => option.value).sort())
    .toEqual(['endDate', 'startDate', 'taskCompletedPercentage', 'taskFreq', 'taskName', 'taskStatus', 'taskType'])
  await user.selectOptions(sort, 'taskCompletedPercentage')
  await user.click(button(/Ascending order/))
  await user.click(button('Next'))
  expect(last(api.tasks).query).toMatchObject({ page: '2', sortOrder: 'desc', sortBy: 'taskCompletedPercentage' })
  await user.click(button('Previous'))
  expect(last(api.tasks).query.page).toBe('1')
  await user.click(button('Next'))
  await user.selectOptions(field('Rows per page'), '25')
  expect(last(api.tasks).query).toMatchObject({ page: '1', limit: '25' })
  expect(screen.getByText('Page 1 of 3')).toBeTruthy()
  await user.selectOptions(field('Rows per page'), '50')
  expect(screen.getByText('Page 1 of 2')).toBeTruthy()
  await user.click(button('Next'))
  await user.selectOptions(field('Filter by status'), 'Hold')
  expect(last(api.tasks).query.page).toBe('1')
})

it('keeps usable rows on a failed refresh, retries and refreshes lookup snapshots', async () => {
  const { api, user } = await start()
  const pending = Promise.withResolvers()
  api.tasks.mockReturnValueOnce(pending.promise)
  await user.click(button('Refresh tasks'))
  expect(screen.getByText('Refreshing tasks…')).toBeTruthy()
  await act(async () => pending.resolve(failure('DATABASE_UNAVAILABLE', 503)))
  expect(screen.getByRole('alert').textContent).toMatch(/database is unavailable.*previous results/)
  expect(screen.getByText(task.taskName)).toBeTruthy()
  await user.click(button('Try again'))
  expect(screen.queryByRole('alert')).toBeNull()
  expect(api.users).toHaveBeenCalledTimes(2)
  expect(api.projects).toHaveBeenCalledTimes(2)
})

it('loads every project and user page and resolves names from the second page in details and edit', async () => {
  const api = setup()
  const projects = Array.from({ length: 100 }, (_, i) => ({ ...project, projectId: id(200+i), projectName: 'Park ' + i }))
  const users = Array.from({ length: 100 }, (_, i) => ({ ...ada, userId: id(400+i), email: 'test' + i + '@example.com' }))
  for (const [mock, first, last] of [[api.projects, projects, [project]], [api.users, users, [ada, ben]]]) {
    mock.mockImplementation(({ query }) => success(page(query.page === '1' ? first : last,
      { page: Number(query.page), limit: 100, totalItems: first.length + last.length })))
  }
  render(<TasksPage />)
  expect(await screen.findByRole('cell', { name: project.projectName })).toBeTruthy()
  for (const mock of [api.projects, api.users]) {
    expect(mock).toHaveBeenCalledTimes(2)
    expect(last(mock).query).toEqual({ page: '2', limit: '100' })
  }
  fireEvent.click(button('View ' + task.taskName))
  expect(await dialog().findByText(ben.email)).toBeTruthy()
  fireEvent.click(button('Edit'))
  expect((await screen.findByLabelText('Project')).value).toBe(project.projectId)
  set('Search projects', 'Park 79')
  expect(field('Project').value).toBe(project.projectId)
  expect(field('Project').options).toHaveLength(3)
  expect(api.projects).toHaveBeenCalledTimes(2)
})

it('distinguishes absent projects and no users, linking to Projects when creation is impossible', async () => {
  setup({ projects: [], users: [], tasks: [] })
  render(<MemoryRouter><TasksPage /></MemoryRouter>)
  expect((await screen.findByRole('link', { name: 'Go to Projects' })).getAttribute('href')).toBe('/projects')
  expect(button('New Task').disabled).toBe(true)
  expect(screen.queryByText(/Unable to load/)).toBeNull()
})

it('blocks missing project data, retries and permits creation when the selected project is available', async () => {
  const api = setup()
  const pending = Promise.withResolvers()
  api.projects.mockReturnValueOnce(pending.promise)
  api.users.mockResolvedValueOnce(failure('PERMISSION_DENIED', 403))
  render(<TasksPage />)
  expect(screen.getByText('Loading projects…')).toBeTruthy()
  expect(screen.getByText('Loading users…')).toBeTruthy()
  expect(button('New Task').disabled).toBe(true)
  await act(async () => pending.resolve(failure('DATABASE_UNAVAILABLE', 503)))
  expect(button('New Task').disabled).toBe(true)
  fireEvent.click(button('Retry projects'))
  fireEvent.click(button('Retry users'))
  await waitFor(() => expect(button('New Task').disabled).toBe(false))
  expect(api.projects).toHaveBeenCalledTimes(2)
  expect(api.users).toHaveBeenCalledTimes(2)
})

it('cancels a superseded directory read and ignores its late failure', async () => {
  const api = setup()
  const pending = Promise.withResolvers()
  api.users.mockReturnValueOnce(pending.promise)
  render(<TasksPage />)
  await screen.findByText(task.taskName)
  const original = last(api.users)
  fireEvent.click(button('Refresh tasks'))
  await waitFor(() => expect(api.users).toHaveBeenCalledTimes(2))
  expect(original.signal.aborted).toBe(true)
  await act(async () => pending.resolve(failure('DATABASE_UNAVAILABLE', 503)))
  expect(screen.queryByText(/Unable to load users/)).toBeNull()
})

it('does not publish an incomplete second page as a complete lookup', async () => {
  const api = setup()
  api.projects.mockResolvedValueOnce(success(page([project], { totalItems: 2, limit: 1 })))
    .mockResolvedValueOnce(success(page([project], { page: 2, totalItems: 2, limit: 1 })))
  render(<TasksPage />)
  expect(await screen.findByText(/Unable to load projects/)).toBeTruthy()
  expect(button('New Task').disabled).toBe(true)
})

it('shows missing relationships and preserves all selected IDs while a user lookup has failed', async () => {
  const api = setup({ projects: [nextProject] })
  api.users.mockResolvedValueOnce(failure('DATABASE_UNAVAILABLE', 503))
  render(<TasksPage />)
  expect(await screen.findByText('2 unavailable')).toBeTruthy()
  fireEvent.click(button('View ' + task.taskName))
  expect(await dialog().findByText(/Unavailable project/)).toBeTruthy()
  expect(dialog().getAllByText(/Unavailable user/)).toHaveLength(2)
  fireEvent.click(button('Edit'))
  await screen.findByLabelText('Task Name')
  set('Task Name', 'Updated name')
  expect(dialog().getAllByRole('button', { name: /Remove Unavailable user/ })).toHaveLength(2)
  expect(button('Save Changes').disabled).toBe(true)
  fireEvent.click(dialog().getByRole('button', { name: 'Retry users' }))
  expect(await dialog().findByRole('button', { name: 'Remove ' + ada.email })).toBeTruthy()
  expect(field('Task Name').value).toBe('Updated name')
  fireEvent.click(button('Save Changes'))
  expect(await dialog().findByText('Choose an available project.')).toBeTruthy()
  expect(api.write).not.toHaveBeenCalled()
})

it('rejects malformed tasks, wrong detail IDs, invalid pagination and mismatched deletion results', async () => {
  for (const data of [page([{ ...task, userIds: '[]' }]), page([{ ...task, userIds: [id(1), id(1)] }]),
    page([{ ...task, taskCompletedPercentage: '75' }]), page([{ ...task, taskCompletedPercentage: 101 }]),
    { items: [task], pagination: {} }]) {
    fetch.mockResolvedValueOnce(success(data))
    await expect(getAllTasks({})).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  }
  fetch.mockResolvedValueOnce(success(task))
  await expect(getTaskById(id(8))).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  fetch.mockResolvedValueOnce(success({ id: id(9), deleted: true }))
  await expect(deleteTask(task.taskId)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
})

it('recovers from an offline task API without showing diagnostic text', async () => {
  const api = setup()
  api.tasks.mockRejectedValueOnce(new Error('Private diagnostic'))
  render(<TasksPage />)
  expect(await screen.findByText('Unable to reach the server.')).toBeTruthy()
  expect(screen.queryByText(/Private diagnostic/)).toBeNull()
  fireEvent.click(button('Try again'))
  expect(await screen.findByText(task.taskName)).toBeTruthy()
})

it('distinguishes equal project names and dates in the list, filters and project selector', async () => {
  const { user } = await start({ projects: [project, { ...project, projectId: nextProject.projectId }] })
  expect(screen.getByRole('cell', { name: 'Pine Ridge · 00000001' })).toBeTruthy()
  await user.click(button('New Task'))
  for (const label of ['Filter by project', 'Project']) {
    const options = [...field(label).options].slice(1)
    expect(options.map(option => option.text)).toEqual(['Pine Ridge · 00000001', 'Pine Ridge · 00000002'])
    expect(options.map(option => option.value)).toEqual([project.projectId, nextProject.projectId])
  }
})
