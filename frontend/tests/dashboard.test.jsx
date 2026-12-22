import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import BaseApp from '../src/App'
import asAdmin from './asAdmin'
const App = asAdmin(BaseApp)
import { getDashboardSummary } from '../src/services/dashboardService'
import { data, empty, none } from './dashboardFixture.json'

const ok = data => Response.json({ success: true, message: 'OK', data })
const failed = () => Response.json({ success: false, code: 'DATABASE_UNAVAILABLE', message: 'Private diagnostic' }, { status: 503 })
const refresh = () => fireEvent.click(screen.getByRole('button', { name: 'Refresh dashboard' }))
const filter = (name, value) => fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } })
const region = name => within(screen.getByRole('region', { name }))
function start(value = data) {
  const read = vi.fn(() => ok(value))
  fetch.mockImplementation(async (url, options) => {
    if (url.pathname === '/api/dashboard/summary') return read(url, options)
    if (url.pathname.startsWith('/api/health')) return ok({ connected: true, schemaValid: true })
    return ok({ items: [], pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 0 } })
  })
  window.history.replaceState(null, '', '/dashboard')
  const view = render(<App />)
  return { read, view }
}

const aim = 'Manage forest projects, coordinate your team, and track field observations in one place.'

it('shows the original welcome and aim before the overview and four live totals', async () => {
  start()
  const heading = screen.getByRole('heading', { level: 1, name: 'Welcome to wildTasks' })
  expect(within(heading).getByText('wildTasks').tagName).toBe('SPAN')
  expect(screen.getByText(aim)).toBeTruthy()
  const overview = screen.getByRole('heading', { name: 'Dashboard overview' })
  expect(heading.compareDocumentPosition(overview) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  await screen.findByText('37.3%')
  expect(region('Quick access').getAllByRole('link')).toHaveLength(4)
})

it('uses the current local calendar date independently of the UTC analytics snapshot', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2032, 1, 29, 12))
  start()
  expect(screen.getByText('Sunday, February 29, 2032')).toBeTruthy()
  await screen.findByText('Last updated 23:59:59 UTC')
  expect(screen.getByText('Sunday, February 29, 2032')).toBeTruthy()
})

it('renders accessible charts, rates, workload, deadlines and independent coverage from a backend snapshot', async () => {
  const { read } = start()
  await screen.findByText('Last updated 23:59:59 UTC')
  expect(read).toHaveBeenCalledTimes(1)
  expect(read.mock.calls[0][1]).toMatchObject({ method: 'GET', cache: 'no-store' })
  expect(region('Project status').getByText(/33.3% completed/)).toBeTruthy()
  expect(region('Task status').getByText(/2 pending/)).toBeTruthy()
  expect(screen.getAllByRole('progressbar', { name: 'Average task completion' })).toBeTruthy()
  expect(screen.getByText('37.3%')).toBeTruthy()
  expect(region('Project progress').getByText('6%')).toBeTruthy()
  expect(region('Project progress').getByText('No tasks')).toBeTruthy()
  expect(region('Overdue tasks').getByText('1 day overdue')).toBeTruthy()
  expect(region('Upcoming tasks').getByText('4 days left')).toBeTruthy()
  expect(region('User workload').getByText('alpha@example.com')).toBeTruthy()
  expect(region('Field log analytics').getByText('Not specified')).toBeTruthy()
  expect(region('Location coverage').getByText('With coordinates')).toBeTruthy()
  expect(region('Photo references').getByText('Without photo')).toBeTruthy()
})

it.each([['Projects', 'projects', 3], ['Users','users',3], ['Tasks','tasks',3], ['Field Logs','logs',2]])(
  'navigates the %s total to the existing list', async (label, path, count) => {
    start()
    const card = await screen.findByRole('link', { name: new RegExp('Total ' + label) })
    expect(within(card).getByText(String(count))).toBeTruthy()
    fireEvent.click(card)
    await screen.findByRole('heading', { level: 1, name: label })
    expect(location.pathname).toBe('/' + path)
  })

it('renders empty results without invented rates or filled rings', async () => {
  start(empty)
  await screen.findByText(/No records yet/)
  expect(screen.getAllByText('No projects')).toHaveLength(1)
  expect(document.querySelectorAll('.dash-ring circle')).toHaveLength(0)
  expect(document.body.textContent).not.toMatch(/NaN|Infinity/)
})

it('combines and clears filters without replacing global totals with filtered counts', async () => {
  const { read } = start()
  await screen.findByText('Total Tasks')
  read.mockImplementation(() => ok(none))
  filter('Task status', 'Yet to start')
  await screen.findByText('No tasks match these filters.')
  const projectId = data.projects.progress[0].projectId
  const userId = data.users.workload[0].userId
  filter('Project', projectId)
  filter('Assigned user', userId)
  await waitFor(() => expect(Object.fromEntries(read.mock.calls.at(-1)[0].searchParams))
    .toEqual({ projectId, userId, taskStatus: 'Yet to start' }))
  expect(screen.getByRole('link', { name: /Total Tasks 3/ })).toBeTruthy()
  read.mockImplementation(() => ok(data))
  fireEvent.click(screen.getByText('Clear filters'))
  await screen.findByText('37.3%')
  expect(read.mock.calls.at(-1)[0].search).toBe('')
})

it('shows initial loading, stale refresh warning, retry and timestamp', async () => {
  const { read } = start()
  expect(screen.getByText('Loading dashboard…')).toBeTruthy()
  await screen.findByText('37.3%')
  read.mockReturnValueOnce(failed())
  refresh()
  expect(screen.getByText('Refreshing dashboard…')).toBeTruthy()
  await screen.findByText(/figures may be stale/)
  expect(screen.getByText('37.3%')).toBeTruthy()
  read.mockReturnValueOnce(ok({ ...data, generatedAt: '2027-01-11T23:59:59.500Z' }))
  fireEvent.click(screen.getByText('Try again'))
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  expect(read).toHaveBeenCalledTimes(3)
})

it('aborts superseded reads, ignores late responses and cancels on unmount', async () => {
  const { read, view } = start()
  await screen.findByText('37.3%')
  const old = Promise.withResolvers()
  read.mockReturnValueOnce(old.promise)
  refresh()
  await waitFor(() => expect(read).toHaveBeenCalledTimes(2))
  read.mockReturnValueOnce(ok(none))
  filter('Task status', 'Yet to start')
  await screen.findByText('No tasks match these filters.')
  expect(read.mock.calls[1][1].signal.aborted).toBe(true)
  await act(async () => old.resolve(ok(data)))
  expect(screen.queryByText('37.3%')).toBeNull()
  read.mockReturnValueOnce(new Promise(() => {}))
  refresh()
  await waitFor(() => expect(read).toHaveBeenCalledTimes(4))
  view.unmount()
  expect(read.mock.calls[3][1].signal.aborted).toBe(true)
})

it.each(['network', 'database'])('handles %s failures without false zero counts', async reason => {
  const { read } = start()
  if (reason === 'network') read.mockRejectedValueOnce(new Error('Private diagnostic'))
  else read.mockReturnValueOnce(failed())
  await screen.findByText('Unable to load dashboard')
  expect(screen.getByRole('heading', { name: 'Welcome to wildTasks' })).toBeTruthy()
  expect(screen.getByText(aim)).toBeTruthy()
  expect(screen.queryByText('Total Projects')).toBeNull()
  expect(document.body.textContent).not.toContain('Private diagnostic')
  expect(screen.getByRole('link', { name: 'Projects' })).toBeTruthy()
  fireEvent.click(screen.getByText('Try again'))
  await screen.findByText('Total Projects')
})

it.each([{}, { ...data, tasks: {} }, { ...data, generatedAt: 'invalid' },
  { ...data, fieldLogs: { ...data.fieldLogs, types: [] } }])('rejects malformed snapshots', async invalid => {
  fetch.mockResolvedValueOnce(ok(invalid))
  await expect(getDashboardSummary()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
})
