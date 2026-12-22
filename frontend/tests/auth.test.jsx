import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { AuthProvider } from '../src/context/AuthContext'
import App from '../src/App'
import { ada, ben, task, project, page, success, failure } from './taskFixture'
import { log } from './logFixture'
import { data } from './dashboardFixture.json'
import { readFileSync } from 'node:fs'

afterEach(() => vi.unstubAllEnvs())
function start(path, user, handlers = {}) {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'isolated.apps.googleusercontent.com')
  let callback
  vi.stubGlobal('google', { accounts: { id: {
    initialize(options) { callback = options.callback },
    renderButton(target) {
      const button = document.createElement('button')
      button.textContent = 'Test identity'
      button.onclick = () => callback({ credential: 'isolated' })
      target.append(button)
    },
  } } })
  window.history.replaceState(null, '', path)
  fetch.mockImplementation(async (url, options) => {
    const key = url.pathname.slice(5)
    if (handlers[key]) return handlers[key](options)
    if (key === 'auth/me') return user ? success(user) : failure('AUTH_REQUIRED', 401)
    if (key === 'auth/challenge') return success({ nonce: 'test' })
    if (key === 'auth/google') return success(ben)
    if (key === 'auth/logout') return success({})
    if (key === 'dashboard/summary') return success(data)
    if (key.startsWith('health')) return success({ connected: true, schemaValid: true })
    if (key === 'tasks') return success(page([task]))
    if (key === 'projects') return success(page([project], { limit: Number(url.searchParams.get('limit')) }))
    if (key === 'logs') return success(page([log]))
    return failure('FORBIDDEN', 403)
  })
  render(<AuthProvider><App /></AuthProvider>)
}

it('checks the session before rendering, redirects to login and signs in with cookie and CSRF protection', async () => {
  start('/tasks')
  expect(screen.getByText('Checking your session…')).toBeTruthy()
  expect(screen.queryByRole('navigation')).toBeNull()
  fireEvent.click(await screen.findByText('Test identity'))
  await screen.findByText('My dashboard')
  expect(location.pathname).toBe('/dashboard')
  const options = fetch.mock.calls.find(([url]) => url.pathname.endsWith('/google'))[1]
  expect(options.credentials).toBe('include')
  expect(options.headers['X-WildTasks']).toBe('1')
  expect(localStorage.length + sessionStorage.length).toBe(0)
})

it('retains forest art and logo on the authorized-only login page', async () => {
  start('/login')
  await screen.findByText('Test identity')
  expect(document.querySelector('.welcome h1').textContent).toBe('Welcome to wildTasks')
  expect(document.querySelector('img').getAttribute('src')).toBe('/pine.svg')
  expect(screen.getByText(/Authorized users only/)).toBeTruthy()
  expect(document.querySelector('input')).toBeNull()
  const css = readFileSync('src/index.css', 'utf8')
  expect(css).toContain('forest-portrait.webp')
  expect(css).toContain('forest.webp')
})

it.each([['ACCOUNT_DENIED', 403], ['IDENTITY_REJECTED', 401]])('keeps %s feedback safe', async (code, status) => {
  start('/login', null, { 'auth/google': () => failure(code, status) })
  fireEvent.click(await screen.findByText('Test identity'))
  expect((await screen.findByRole('alert')).textContent).not.toContain('diagnostic')
  expect(location.pathname).toBe('/login')
})

it('fails closed on network errors', async () => {
  start('/profile', null, { 'auth/me': () => Promise.reject(new Error()), 'auth/challenge': () => Promise.reject(new Error()) })
  await screen.findByText(/Unable to reach/)
  expect(screen.queryByText('My Profile')).toBeNull()
})

it('restores the administrator dashboard and menu from login', async () => {
  start('/login', ada)
  await screen.findByRole('heading', { name: 'User workload' })
  expect(screen.getByRole('link', { name: 'Users' })).toBeTruthy()
  expect(screen.getByText('Dashboard overview')).toBeTruthy()
})

it.each(['/settings', '/users'])('denies regular accounts at %s', async path => {
  start(path, ben)
  await screen.findByRole('heading', { name: 'Access denied' })
  expect(screen.queryByRole('link', { name: 'Users' })).toBeNull()
  expect(location.pathname).toBe('/access-denied')
})

it('personal dashboard hides global statistics and workload', async () => {
  start('/dashboard', ben)
  await screen.findByText('My Upcoming Tasks')
  expect(screen.queryByText('Total Users')).toBeNull()
  expect(screen.queryByText('User workload')).toBeNull()
  expect(screen.queryByLabelText('Assigned user')).toBeNull()
})

it('keyboard profile, Escape focus and logout clear protected content', async () => {
  start('/dashboard', ben)
  const keyboard = userEvent.setup()
  const button = await screen.findByRole('button', { name: 'Account menu' })
  button.focus()
  await keyboard.keyboard('{Enter}{Escape}')
  expect(document.activeElement).toBe(button)
  await keyboard.keyboard('{Enter}{Tab}{Enter}')
  await screen.findByText(ben.mobile)
  await keyboard.click(button)
  await keyboard.click(screen.getByText('Logout'))
  await screen.findByText('Test identity')
  expect(screen.queryByText(ben.mobile)).toBeNull()
  expect(location.pathname).toBe('/login')
})

it('reports unconfirmed logout and clears private views', async () => {
  start('/profile', ben, { 'auth/logout': () => Promise.reject(new Error()) })
  await screen.findByText(ben.mobile)
  fireEvent.click(screen.getByRole('button', { name: 'Account menu' }))
  fireEvent.click(screen.getByText('Logout'))
  await screen.findByText('Retry logout')
  expect(screen.queryByText(ben.mobile)).toBeNull()
})

it('redirects after an expired API response', async () => {
  start('/dashboard', ben, { 'dashboard/summary': () => failure('AUTH_REQUIRED', 401) })
  await screen.findByText(/Session ended/)
  expect(location.pathname).toBe('/login')
})

it('regular projects are read only', async () => {
  start('/projects', ben)
  await screen.findByText(project.projectName)
  expect(screen.queryByRole('button', { name: /New Project|Edit|Delete/ })).toBeNull()
})

it('regular tasks allow only shared progress edits and never request the user directory', async () => {
  const write = vi.fn(() => success(task))
  start('/tasks', ben, { ['tasks/' + task.taskId]: o => o.method === 'PUT' ? write(o) : success(task) })
  fireEvent.click(await screen.findByRole('button', { name: /Edit Bird/ }))
  const percentage = await screen.findByLabelText('Completion Percentage')
  expect(screen.queryByLabelText('Task Name')).toBeNull()
  expect(screen.queryByRole('button', { name: /New Task|Delete/ })).toBeNull()
  fireEvent.change(percentage, { target: { value: '50' } })
  fireEvent.click(screen.getByText('Save Progress'))
  await waitFor(() => expect(write).toHaveBeenCalledOnce())
  expect(JSON.parse(write.mock.calls[0][0].body)).toEqual({ taskStatus: 'In progress', taskCompletedPercentage: 50 })
  expect(fetch.mock.calls.some(([url]) => url.pathname === '/api/users')).toBe(false)
})

it('regular field logs allow creation and edits without deletion', async () => {
  start('/logs', ben)
  await screen.findByRole('button', { name: /^Edit / })
  expect(screen.getByText('New Field Log')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /^Delete / })).toBeNull()
})
