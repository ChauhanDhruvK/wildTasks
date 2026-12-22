import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import BaseProjectsPage from '../src/pages/ProjectsPage'
import asAdmin from './asAdmin'
const ProjectsPage = asAdmin(BaseProjectsPage)
import { getAllProjects, getProjectById, deleteProject } from '../src/services/projectService'
import { project, button, field, start, page, success, failure, request } from './projectFixture'

it('shows loading, requests the default server page and renders all five columns', async () => {
  const pending = Promise.withResolvers()
  fetch.mockReturnValueOnce(pending.promise)
  render(<ProjectsPage />)
  expect(screen.getByText('Loading projects…')).toBeTruthy()
  await act(async () => pending.resolve(success(page([project], { totalItems: 21 }))))
  expect(request()).toMatchObject({
    method: 'GET', path: '/api/projects', query: { page: '1', limit: '10', sortBy: 'projectName', sortOrder: 'asc' },
  })
  expect(screen.getAllByRole('columnheader').map(cell => cell.textContent))
    .toEqual(['Project Name', 'Status', 'Start Date', 'End Date', 'Actions'])
  expect(screen.getByText('29 Feb 2028')).toBeTruthy()
  expect(screen.getByText('10 Mar 2028')).toBeTruthy()
  expect(screen.getByText('21')).toBeTruthy()
  expect(screen.getByText('Page 1 of 3')).toBeTruthy()
  expect(button('Previous').disabled).toBe(true)
  for (const action of ['View', 'Edit', 'Delete']) expect(button(action + ' Willow survey')).toBeTruthy()
})

it('distinguishes a new workspace from an empty filter and clears it', async () => {
  const user = await start(page([]))
  expect(screen.queryByRole('navigation', { name: 'Pagination' })).toBeNull()
  fetch.mockResolvedValueOnce(success(page([])))
  await user.selectOptions(field('Filter by status'), 'Hold')
  expect(await screen.findByText('No matching projects')).toBeTruthy()
  expect(request().query.status).toBe('Hold')
  fetch.mockResolvedValueOnce(success(page()))
  await user.click(button('Clear filters'))
  expect(await screen.findByText(project.projectName)).toBeTruthy()
  expect(request().query.status).toBeUndefined()
})

it('debounces search for 300ms, trims the term and resets paging, including clear', async () => {
  const user = await start(page([project], { totalItems: 11 }))
  fetch.mockResolvedValueOnce(success(page([project], { totalItems: 11, page: 2 })))
  await user.click(button('Next'))
  await screen.findByText('Page 2 of 2')
  vi.useFakeTimers()
  fetch.mockImplementation(async () => success(page()))
  const input = field('Search projects')
  fireEvent.change(input, { target: { value: 'wi' } })
  await act(async () => vi.advanceTimersByTimeAsync(250))
  fireEvent.change(input, { target: { value: ' willow ' } })
  await act(async () => vi.advanceTimersByTimeAsync(299))
  expect(fetch).toHaveBeenCalledTimes(2)
  await act(async () => vi.advanceTimersByTimeAsync(1))
  expect(fetch).toHaveBeenCalledTimes(3)
  expect(request().query).toMatchObject({ search: 'willow', page: '1' })
  fireEvent.click(button('Clear search'))
  await act(async () => vi.advanceTimersByTimeAsync(1))
  expect(request().query.search).toBeUndefined()
  expect(input.value).toBe('')
  expect(document.activeElement).toBe(input)
})

it('aborts superseded search reads immediately and ignores late responses', async () => {
  const stale = Promise.withResolvers()
  fetch.mockReturnValueOnce(stale.promise).mockResolvedValueOnce(success(page()))
  const view = render(<ProjectsPage />)
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
  const original = request()
  fireEvent.change(field('Search projects'), { target: { value: 'will' } })
  expect(original.signal.aborted).toBe(true)
  await screen.findByText(project.projectName)
  await act(async () => stale.resolve(success(page([]))))
  expect(screen.getByText(project.projectName)).toBeTruthy()
  fetch.mockReturnValueOnce(new Promise(() => {}))
  fireEvent.click(button('Refresh projects'))
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3))
  const active = request()
  view.unmount()
  expect(active.signal.aborted).toBe(true)
})

it('combines server-side filtering, sorting, paging and limit changes', async () => {
  const user = await start(page([project], { totalItems: 58 }))
  fetch.mockImplementation(async url => {
    const query = url.searchParams
    return success(page([project], { totalItems: 58, page: Number(query.get('page')), limit: Number(query.get('limit')) }))
  })
  await user.selectOptions(field('Filter by status'), 'In progress')
  for (const value of ['status', 'endDate', 'projectName', 'startDate']) {
    await user.selectOptions(field('Sort by'), value)
    expect(request().query.sortBy).toBe(value)
  }
  await user.click(button(/Ascending order/))
  await user.click(button('Next'))
  expect(request().query).toEqual({ status: 'In progress', sortBy: 'startDate', sortOrder: 'desc', page: '2', limit: '10' })
  await user.click(button('Previous'))
  expect(request().query.page).toBe('1')
  await user.click(button('Next'))
  await user.selectOptions(field('Rows per page'), '25')
  expect(request().query).toMatchObject({ limit: '25', page: '1' })
  expect(screen.getByText('Page 1 of 3')).toBeTruthy()
  await user.selectOptions(field('Rows per page'), '50')
  expect(screen.getByText('Page 1 of 2')).toBeTruthy()
  await user.click(button(/Descending order/))
  expect(request().query.sortOrder).toBe('asc')
})

it('keeps usable data during refresh and a failed refresh, then retries the read', async () => {
  const user = await start()
  const pending = Promise.withResolvers()
  fetch.mockReturnValueOnce(pending.promise)
  await user.click(button('Refresh projects'))
  expect(screen.getByText('Refreshing projects…')).toBeTruthy()
  expect(button('Refresh projects').disabled).toBe(true)
  expect(screen.getByText(project.projectName)).toBeTruthy()
  await act(async () => pending.resolve(failure('DATABASE_UNAVAILABLE', 503)))
  expect(screen.getByRole('alert').textContent).toContain('Showing the previous results')
  expect(screen.getByText(project.projectName)).toBeTruthy()
  fetch.mockResolvedValueOnce(success(page([])))
  await user.click(button('Try again'))
  expect(await screen.findByText('No projects yet')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

it.each([
  ['DATABASE_UNAVAILABLE', 'database is unavailable'],
  ['RATE_LIMIT_EXCEEDED', 'Request limit reached'],
  ['SCHEMA_MISMATCH', 'database structure'],
  ['PERMISSION_DENIED', 'Database access denied'],
])('handles %s during a read and offers retry without exposing provider errors', async (code, message) => {
  fetch.mockResolvedValueOnce(failure(code, code === 'PERMISSION_DENIED' ? 403 : 503))
  render(<ProjectsPage />)
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain(message)
  expect(alert.textContent).not.toContain('Private diagnostic')
  fetch.mockResolvedValueOnce(success(page()))
  fireEvent.click(button('Try again'))
  await screen.findByText(project.projectName)
})

it('handles a backend timeout and an unreachable backend', async () => {
  vi.useFakeTimers()
  fetch.mockImplementationOnce((url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason))
  }))
  render(<ProjectsPage />)
  await act(async () => vi.advanceTimersByTimeAsync(10001))
  expect(screen.getByRole('alert').textContent).toContain('timed out')
  await act(async () => fireEvent.click(button('Try again')))
  expect(screen.getByRole('alert').textContent).toContain('Unable to reach')
})

it('rejects a malformed list, mismatched item or unconfirmed deletion', async () => {
  fetch.mockResolvedValueOnce(success({ items: [] })).mockResolvedValueOnce(success({ ...project, projectId: 'different' }))
    .mockResolvedValueOnce(success({ id: project.projectId, deleted: false }))
  await expect(getAllProjects({})).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  await expect(getProjectById(project.projectId)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  await expect(deleteProject(project.projectId)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  expect(fetch).toHaveBeenCalledTimes(3)
})

it('recovers from a requested page disappearing after external changes', async () => {
  const user = await start(page([project], { totalItems: 11 }))
  fetch.mockResolvedValueOnce(success(page([], { page: 2, totalItems: 1 })))
    .mockResolvedValueOnce(success(page()))
  await user.click(button('Next'))
  expect(await screen.findByText('Page 1 of 1')).toBeTruthy()
  expect(request(-2).query.page).toBe('2')
  expect(request().query.page).toBe('1')
  expect(screen.getByText(project.projectName)).toBeTruthy()
})

it('never labels an older page as results for a failed replacement filter', async () => {
  const user = await start()
  fetch.mockResolvedValueOnce(failure('DATABASE_UNAVAILABLE', 503))
  await user.selectOptions(field('Filter by status'), 'Completed')
  expect(await screen.findByText('Unable to load projects')).toBeTruthy()
  expect(screen.queryByText(project.projectName)).toBeNull()
  expect(field('Filter by status').value).toBe('Completed')
})
