import { createElement } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, vi } from 'vitest'
import BaseTasksPage from '../src/pages/TasksPage'
import asAdmin from './asAdmin'
const TasksPage = asAdmin(BaseTasksPage)

export const id = n => '10000000-0000-4000-8000-' + String(n).padStart(12, '0')
export const project = {
  projectId: id(1), projectName: 'Pine Ridge', startDate: '2028-02-01', endDate: '2028-02-29', status: 'In progress',
}
export const nextProject = {
  ...project, projectId: id(2), projectName: 'Foothill', startDate: '2028-03-01', endDate: '2028-03-31',
}
export const ada = { userId: id(3), email: 'ada@example.com', mobile: '+12025550123', type: 'admin' }
export const ben = { userId: id(4), email: 'ben@example.com', mobile: '+12025550142', type: 'user' }
export const task = {
  taskId: id(5), taskName: 'Bird census', taskType: 'Survey', desc: 'Count birds at the pond',
  projectId: project.projectId, startDate: '2028-02-10', endDate: '2028-02-20',
  userIds: [ada.userId, ben.userId], taskFreq: 'Monthly', taskStatus: 'In progress', taskCompletedPercentage: 35,
}
export const path = '/api/tasks/' + task.taskId
export function page(items, { page = 1, limit = 10, totalItems = items.length } = {}) {
  return { items, pagination: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) } }
}
export const success = (data, status = 200) => Response.json({ success: true, message: 'OK', data }, { status })
export const failure = (code, status, errors) =>
  Response.json({ success: false, code, message: 'Private diagnostic', errors }, { status })

export function setup({ tasks = [task], projects = [project, nextProject], users = [ada, ben] } = {}) {
  const api = {
    tasks: vi.fn(() => success(page(tasks))),
    projects: vi.fn(() => success(page(projects, { limit: 100 }))),
    users: vi.fn(() => success(page(users, { limit: 100 }))),
    detail: vi.fn(() => success(task)),
    write: vi.fn(() => failure('DATABASE_READ_ONLY', 403)),
  }
  fetch.mockImplementation(async (url, options) => {
    const args = { path: url.pathname, query: Object.fromEntries(url.searchParams), signal: options.signal,
      method: options.method, body: options.body && JSON.parse(options.body), cache: options.cache }
    if (options.method !== 'GET') return api.write(args)
    if (url.pathname === path) return api.detail(args)
    return api[url.pathname.split('/').at(-1)](args)
  })
  return api
}

export const button = name => screen.getByRole('button', { name })
export const field = name => screen.getByLabelText(name)
export const set = (label, value) => fireEvent.change(field(label), { target: { value } })
export const dialog = () => within(screen.getByRole('dialog'))
export const last = mock => mock.mock.calls.at(-1)[0]

export async function start(options) {
  const api = setup(options)
  const user = userEvent.setup()
  const view = render(createElement(TasksPage))
  await waitFor(() => expect(screen.queryByText('Loading tasks…')).toBeNull())
  await waitFor(() => expect(screen.queryByText(/Loading (projects|users)…/)).toBeNull())
  return { api, user, view }
}

export async function edit(user) {
  await user.click(button('Edit ' + task.taskName))
  await screen.findByLabelText('Task Name')
}

export function fill() {
  set('Task Name', '  Pond count  ')
  set('Task Type', '  Habitat  ')
  set('Project', project.projectId)
  set('Task Frequency', 'Weekly')
  set('Start Date', '2028-02-29')
  set('End Date', '2028-02-29')
}
