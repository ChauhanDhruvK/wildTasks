import { StrictMode } from 'react'
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import BaseApp from '../src/App'
import asAdmin from './asAdmin'
const App = asAdmin(BaseApp)
import { data } from './dashboardFixture.json'
import * as healthService from '../src/services/healthService'
import useBackendHealth from '../src/hooks/useBackendHealth'

const backend = () => Response.json({ success: true, message: 'wildTasks backend is running' })
const database = () => Response.json({
  success: true, message: 'Database ready', data: { connected: true, schemaValid: true },
})
const emptyList = () => Response.json({
  success: true, message: 'Retrieved successfully',
  data: { items: [], pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 0 } },
})
const mainNav = () => within(screen.getByRole('navigation', { name: 'Main navigation' }))
const connected = /Backend and database connected/
const connection = name => screen.findByRole('button', { name })

async function start(path = '/') {
  window.history.replaceState(null, '', path)
  fetch.mockImplementation(async url => {
    if (url.pathname === '/api/health') return backend()
    if (url.pathname === '/api/health/database') return database()
    if (url.pathname === '/api/dashboard/summary') return Response.json({ success: true, message: 'OK', data })
    return emptyList()
  })
  render(<StrictMode><App /></StrictMode>)
  await connection(connected)
  if (path === '/') await screen.findByText('Total Projects')
  return userEvent.setup()
}

it('redirects the root, shows the workspace and checks health only once under StrictMode', async () => {
  await start()
  expect(location.pathname).toBe('/dashboard')
  expect(document.title).toBe('Dashboard · wildTasks')
  expect(document.activeElement).toBe(document.body)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Welcome to wildTasks')
  expect(screen.getByRole('heading', { level: 2, name: 'Dashboard overview' })).toBeTruthy()
  expect(mainNav().getByRole('link', { name: 'Dashboard' }).getAttribute('aria-current')).toBe('page')
  expect(within(screen.getByRole('region', { name: 'Quick access' })).getAllByRole('link')).toHaveLength(4)
  expect(screen.getByRole('button', { name: 'Account menu' })).toBeTruthy()
  expect(fetch.mock.calls.map(([url, options]) => options.method + ' ' + url.pathname))
    .toEqual(['GET /api/health', 'GET /api/dashboard/summary', 'GET /api/health/database'])
})

it('navigates the project, user, task and field log lists and settings, updates the active link, title and breadcrumbs without rechecking health', async () => {
  const user = await start()
  fetch.mockResolvedValueOnce(Response.json({
    success: true, message: 'Projects retrieved successfully',
    data: { items: [], pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 0 } },
  }))
  fetch.mockResolvedValueOnce(Response.json({
    success: true, message: 'Users retrieved successfully',
    data: { items: [], pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 0 } },
  }))
  fetch.mockImplementation(async () => emptyList())
  for (const [name, path, heading] of [
    ['Projects', '/projects', 'Projects'],
    ['Users', '/users', 'Users'],
    ['Tasks', '/tasks', 'Tasks'],
    ['Field Logs', '/logs', 'Field Logs'],
    ['Settings', '/settings', 'Settings'],
  ]) {
    const link = mainNav().getByRole('link', { name })
    await user.click(link)
    expect(location.pathname).toBe(path)
    expect(document.title).toBe(name + ' · wildTasks')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(heading)
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' }).textContent).toContain(name)
    expect(link.getAttribute('aria-current')).toBe('page')
    expect(mainNav().getAllByRole('link', { current: 'page' })).toHaveLength(1)
    if (name === 'Projects') expect(await screen.findByText('No projects yet')).toBeTruthy()
    if (name === 'Users') expect(await screen.findByText('No users yet')).toBeTruthy()
    if (name === 'Tasks') expect(await screen.findByText('No tasks yet')).toBeTruthy()
    if (name === 'Field Logs') expect(await screen.findByText('No field logs yet')).toBeTruthy()
  }
  expect(screen.getByText('Application information')).toBeTruthy()
  expect(fetch.mock.calls.map(([url]) => url.pathname))
    .toEqual(['/api/health', '/api/dashboard/summary', '/api/health/database', '/api/projects', '/api/users',
      '/api/tasks', '/api/projects', '/api/users', '/api/logs'])
})

it('keeps icon links accessible while collapsed and expands the sidebar again', async () => {
  const user = await start('/tasks')
  await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
  const expand = screen.getByRole('button', { name: 'Expand sidebar' })
  expect(expand.getAttribute('aria-expanded')).toBe('false')
  expect(mainNav().getByRole('link', { name: 'Tasks' }).title).toBe('Tasks')
  await user.click(expand)
  expect(screen.getByText('Main menu')).toBeTruthy()
})

it('shows a useful 404 and a working dashboard link', async () => {
  const user = await start('/unknown/path')
  expect(screen.getByText('404')).toBeTruthy()
  await user.click(screen.getByRole('link', { name: 'Return to dashboard' }))
  expect(location.pathname).toBe('/dashboard')
})

it('offers an accessible mobile drawer, returns focus on Escape and closes on navigation', async () => {
  const user = await start()
  const open = screen.getByRole('button', { name: 'Open navigation' })
  await user.click(open)
  const drawer = () => screen.getByRole('dialog', { name: 'Navigation menu' })
  expect(drawer().getAttribute('aria-modal')).toBe('true')
  expect(drawer().contains(document.activeElement)).toBe(true)
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(open)
  await user.click(open)
  fetch.mockResolvedValueOnce(emptyList())
  await user.click(within(drawer()).getByRole('link', { name: 'Field Logs' }))
  expect(location.pathname).toBe('/logs')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(screen.getByRole('main'))
})

it('distinguishes database failure and recovers from the header with a manual check', async () => {
  const user = userEvent.setup()
  fetch.mockImplementation(async url => url.pathname === '/api/health' ? backend() :
    Response.json({ success: false, message: 'private provider diagnostic' }, { status: 503 }))
  render(<App />)
  const trigger = await connection(/Backend connected but database unavailable/)
  expect(screen.getByText('Connected')).toBeTruthy()
  expect(screen.getByText('Unavailable')).toBeTruthy()
  await user.click(trigger)
  const dialog = within(screen.getByRole('dialog', { name: 'Connection details' }))
  expect(dialog.getByText(/server is reachable/i)).toBeTruthy()
  expect(document.body.textContent).not.toContain('private provider')
  fetch.mockResolvedValueOnce(backend()).mockResolvedValueOnce(database())
  await user.click(dialog.getByRole('button', { name: 'Refresh' }))
  await waitFor(() => expect(dialog.getAllByText('Connected')).toHaveLength(2))
  await user.keyboard('{Escape}')
  expect(document.activeElement).toBe(trigger)
  expect(await connection(connected)).toBe(trigger)
  expect(fetch.mock.calls.filter(([url]) => url.pathname.startsWith('/api/health'))).toHaveLength(4)
})

it('shows checking, then backend offline without claiming database success or blocking navigation', async () => {
  const user = userEvent.setup()
  const pending = Promise.withResolvers()
  fetch.mockReturnValueOnce(pending.promise)
  render(<App />)
  expect(screen.getByRole('button', { name: /Checking connection/ })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Refresh' }).disabled).toBe(true)
  await act(async () => pending.reject(new TypeError('offline')))
  await connection(/Backend unavailable/)
  expect(screen.getByText('Not checked')).toBeTruthy()
  await user.click(mainNav().getByRole('link', { name: 'Projects' }))
  expect(screen.getByRole('heading', { level: 1, name: 'Projects' })).toBeTruthy()
  expect(await screen.findByText('Unable to load projects')).toBeTruthy()
  expect(fetch.mock.calls.map(([url]) => url.pathname)).toEqual(['/api/health', '/api/dashboard/summary', '/api/projects'])
})

it('discards stale results, aborts superseded checks and cancels on unmount', async () => {
  const old = Promise.withResolvers()
  const check = vi.spyOn(healthService, 'checkHealth')
    .mockReturnValueOnce(old.promise).mockResolvedValueOnce({ state: 'connected' })
    .mockReturnValueOnce(new Promise(() => {}))
  const { result, unmount } = renderHook(useBackendHealth)
  await waitFor(() => expect(check).toHaveBeenCalledTimes(1))
  await act(async () => result.current.refresh())
  expect(check.mock.calls[0][0].aborted).toBe(true)
  await act(async () => old.resolve({ state: 'offline' }))
  expect(result.current.state).toBe('connected')
  act(() => { result.current.refresh() })
  unmount()
  expect(check.mock.calls[2][0].aborted).toBe(true)
})
