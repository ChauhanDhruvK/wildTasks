import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import UsersPage from '../src/pages/UsersPage'
import { getAllUsers, getUserById, deleteUser } from '../src/services/userService'
import { member, other, page, success, failure, start, button, field, request, set } from './userFixture'

it('loads the default server page without caching and exposes named actions and readable types', async () => {
  const pending = Promise.withResolvers()
  fetch.mockReturnValueOnce(pending.promise)
  render(<UsersPage />)
  expect(screen.getByText('Loading users…')).toBeTruthy()
  await act(async () => pending.resolve(success(page([member, other], { totalItems: 23 }))))
  expect(request()).toMatchObject({
    path: '/api/users', method: 'GET', cache: 'no-store',
    query: { page: '1', limit: '10', sortBy: 'email', sortOrder: 'asc' },
  })
  expect(screen.getAllByRole('columnheader').map(th => th.textContent))
    .toEqual(['Email Address', 'Mobile Number', 'User Type', 'Actions'])
  const table = within(screen.getByRole('table', { name: 'Users' }))
  expect(table.getByText(member.mobile)).toBeTruthy()
  expect(table.getByText('Admin')).toBeTruthy()
  expect(table.getByText('User')).toBeTruthy()
  expect(screen.getByText('23')).toBeTruthy()
  expect(screen.getByText('Page 1 of 3')).toBeTruthy()
  expect(button('Previous').disabled).toBe(true)
  for (const action of ['View', 'Edit', 'Delete']) expect(button(action + ' ' + member.email)).toBeTruthy()
  expect(localStorage.length + sessionStorage.length).toBe(0)
})

it('separates an empty database from no matches and clears filters', async () => {
  const user = await start(page([]))
  expect(screen.queryByRole('navigation', { name: 'Pagination' })).toBeNull()
  expect(screen.getByText('0')).toBeTruthy()
  fetch.mockResolvedValueOnce(success(page([]))).mockResolvedValueOnce(success(page()))
  await user.selectOptions(field('Filter by type'), 'user')
  expect(await screen.findByText('No matching users')).toBeTruthy()
  expect(request().query.type).toBe('user')
  await user.click(button('Clear filters'))
  expect(await screen.findByText(member.email)).toBeTruthy()
  expect(request().query.type).toBeUndefined()
})

it('debounces email search for 300ms, trims the term, resets the page and restores focus on clear', async () => {
  const user = await start(page([member], { totalItems: 11 }))
  fetch.mockResolvedValueOnce(success(page([other], { page: 2, totalItems: 11 })))
  await user.click(button('Next'))
  await screen.findByText('Page 2 of 2')
  vi.useFakeTimers()
  fetch.mockImplementation(async () => success(page()))
  set('Search users', 'ar')
  await act(async () => vi.advanceTimersByTimeAsync(250))
  set('Search users', '  arden@ex ')
  await act(async () => vi.advanceTimersByTimeAsync(299))
  expect(fetch).toHaveBeenCalledTimes(2)
  await act(async () => vi.advanceTimersByTimeAsync(1))
  expect(fetch).toHaveBeenCalledTimes(3)
  expect(request().query).toMatchObject({ search: 'arden@ex', page: '1' })
  fireEvent.click(button('Clear search'))
  await act(async () => vi.advanceTimersByTimeAsync(1))
  expect(request().query.search).toBeUndefined()
  expect(field('Search users').value).toBe('')
  expect(document.activeElement).toBe(field('Search users'))
})

it('combines a partial mobile including the plus sign with the exact server type', async () => {
  const user = await start()
  fetch.mockImplementation(async () => success(page()))
  await user.selectOptions(field('Filter by type'), 'admin')
  set('Search users', '+0012')
  await waitFor(() => expect(request().query).toMatchObject({ search: '+0012', type: 'admin', page: '1' }))
  expect(fetch.mock.calls.at(-1)[0].search).toContain('search=%2B0012')
})

it('aborts superseded searches before debounce, ignores late results and cancels on unmount', async () => {
  const stale = Promise.withResolvers()
  fetch.mockReturnValueOnce(stale.promise).mockResolvedValueOnce(success(page([other])))
  const view = render(<UsersPage />)
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
  const first = request()
  set('Search users', 'birch')
  expect(first.signal.aborted).toBe(true)
  await screen.findByText(other.email)
  await act(async () => stale.resolve(success(page())))
  expect(screen.queryByText(member.email)).toBeNull()
  expect(screen.getByText(other.email)).toBeTruthy()
  fetch.mockReturnValueOnce(new Promise(() => {}))
  fireEvent.click(button('Refresh users'))
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3))
  const last = request()
  view.unmount()
  expect(last.signal.aborted).toBe(true)
})

it('sends all supported sorts and page sizes to Express and resets the page after a size change', async () => {
  const user = await start(page([member], { totalItems: 51 }))
  fetch.mockImplementation(async url => success(page([member], {
    totalItems: 51, page: Number(url.searchParams.get('page')), limit: Number(url.searchParams.get('limit')),
  })))
  for (const key of ['type', 'email', 'mobile']) {
    await user.selectOptions(field('Sort by'), key)
    expect(request().query.sortBy).toBe(key)
  }
  await user.click(button(/Ascending order/))
  await user.click(button('Next'))
  expect(request().query).toEqual({ page: '2', limit: '10', sortBy: 'mobile', sortOrder: 'desc' })
  await user.click(button('Previous'))
  expect(request().query.page).toBe('1')
  await user.click(button('Next'))
  await user.selectOptions(field('Rows per page'), '25')
  expect(request().query).toMatchObject({ page: '1', limit: '25' })
  expect(screen.getByText('Page 1 of 3')).toBeTruthy()
  await user.selectOptions(field('Rows per page'), '50')
  expect(screen.getByText('Page 1 of 2')).toBeTruthy()
  await user.click(button(/Descending order/))
  expect(request().query.sortOrder).toBe('asc')
})

it('keeps the previous list for a failed same-query refresh and retries on request', async () => {
  const user = await start()
  const pending = Promise.withResolvers()
  fetch.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(success(page([other])))
  await user.click(button('Refresh users'))
  expect(screen.getByText('Refreshing users…')).toBeTruthy()
  expect(button('Refresh users').disabled).toBe(true)
  await act(async () => pending.resolve(failure('DATABASE_UNAVAILABLE', 503)))
  expect(screen.getByRole('alert').textContent).toMatch(/Refresh failed.*previous results/)
  expect(screen.getByText(member.email)).toBeTruthy()
  await user.click(button('Try again'))
  expect(await screen.findByText(other.email)).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('does not display previous contacts for a different query that failed', async () => {
  const user = await start()
  fetch.mockResolvedValueOnce(failure('PERMISSION_DENIED', 403))
  await user.selectOptions(field('Filter by type'), 'user')
  expect(await screen.findByText('Database access denied.')).toBeTruthy()
  expect(screen.queryByText(member.email)).toBeNull()
})

it.each([
  ['DATABASE_UNAVAILABLE', 503, /database is unavailable/],
  ['RATE_LIMIT_EXCEEDED', 503, /Request limit reached/],
  ['SCHEMA_MISMATCH', 503, /database structure/],
])('safely explains %s and offers a read retry', async (code, status, message) => {
  fetch.mockResolvedValueOnce(failure(code, status)).mockResolvedValueOnce(success(page()))
  render(<UsersPage />)
  expect((await screen.findByRole('alert')).textContent).toMatch(message)
  expect(screen.queryByText(/Private diagnostic/)).toBeNull()
  fireEvent.click(button('Try again'))
  expect(await screen.findByText(member.email)).toBeTruthy()
})

it('handles offline and malformed responses without showing internal details', async () => {
  fetch.mockRejectedValueOnce(new Error('Private diagnostic')).mockResolvedValueOnce(new Response('private html'))
  render(<UsersPage />)
  expect(await screen.findByText('Unable to reach the server.')).toBeTruthy()
  fireEvent.click(button('Try again'))
  expect(await screen.findByText('Unexpected response from the server.')).toBeTruthy()
  expect(screen.queryByText(/private/i)).toBeNull()
})

it('rejects malformed IDs, numeric mobiles, unsupported types and inconsistent pagination', async () => {
  for (const data of [page([{ ...member, userId: '..' }]),
    page([{ ...member, mobile: 9876543210 }]), page([{ ...member, type: 'owner' }]),
    { ...page(), pagination: { ...page().pagination, totalPages: 9 } }]) {
    fetch.mockResolvedValueOnce(success(data))
    await expect(getAllUsers({})).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  }
})

it('returns only allowed user management fields and checks identity on reads and deletion acknowledgements', async () => {
  fetch.mockResolvedValueOnce(success({ ...member, isActive: true, lastLoginAt: '2028-01-01T00:00:00.000Z', googleSub: 'private', internal: 'not for UI' }))
    .mockResolvedValueOnce(success(other)).mockResolvedValueOnce(success({ deleted: true, id: other.userId }))
  expect(await getUserById(member.userId)).toEqual({ ...member, isActive: true, lastLoginAt: '2028-01-01T00:00:00.000Z' })
  await expect(getUserById(member.userId)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  await expect(deleteUser(member.userId)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
})
