import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { userInput } from '../src/components/users/userFields'
import { member, other, button, field, start, page, success, failure, request, set } from './userFixture'

const path = '/api/users/' + member.userId
const editButton = 'Edit ' + member.email
const viewButton = 'View ' + member.email
const deleteButton = 'Delete ' + member.email
const writes = () => fetch.mock.calls.filter(([, options]) => options.method !== 'GET')

async function create(user) {
  await user.click(button('New User'))
  set('Email Address', '  BIRCH@Example.com  ')
  set('Mobile Number', '  ' + other.mobile + '  ')
}

async function edit(user) {
  fetch.mockResolvedValueOnce(success(member))
  await user.click(button(editButton))
  await screen.findByLabelText('Email Address')
}

it('opens a labelled form with safe defaults, links required errors and restores focus on Escape', async () => {
  const user = await start()
  const opener = button('New User')
  await user.click(opener)
  expect(screen.getByRole('dialog', { name: 'New User' }).getAttribute('aria-modal')).toBe('true')
  const email = field('Email Address')
  expect(document.activeElement).toBe(email)
  expect(field('User Type').value).toBe('user')
  expect(field('Mobile Number').type).toBe('tel')
  expect(screen.queryByLabelText('User ID')).toBeNull()
  await user.click(button('Create User'))
  expect(email.getAttribute('aria-invalid')).toBe('true')
  expect(document.getElementById(email.getAttribute('aria-describedby')).textContent).toBe('Enter an email address.')
  expect(screen.getByText('Enter a mobile number.')).toBeTruthy()
  await user.keyboard('birch')
  expect(email.value).toBe('birch')
  expect(document.activeElement).toBe(email)
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(opener)
  expect(writes()).toHaveLength(0)
})

it('rejects malformed email and mobile before sending a request', async () => {
  const user = await start()
  await create(user)
  set('Email Address', 'bad..email@example.com')
  set('Mobile Number', '5123456789')
  await user.click(button('Create User'))
  expect(screen.getByText('Enter a valid email address.')).toBeTruthy()
  expect(screen.getByText(/Use 10 digits/)).toBeTruthy()
  expect(writes()).toHaveLength(0)
})

it('enforces normalized email length, exact user types and the backend email syntax', () => {
  const email = 'a'.repeat(242) + '@example.com'
  expect(userInput({ ...member, email: ' ' + email + ' ' }).errors).toEqual({})
  for (const value of ['a' + email, '.bad@example.com', 'bad@host', 'a@host.c', 'a b@example.com']) {
    expect(userInput({ ...member, email: value }).errors.email).toBeTruthy()
  }
  expect(userInput({ ...member, type: 'Admin' }).errors.type).toBeTruthy()
  expect(userInput({ ...member, type: 'owner' }).errors.type).toBeTruthy()
})

it('keeps Indian and international mobile strings intact including boundary lengths and leading zeros', () => {
  for (const mobile of ['6123456789', '9876543210', '+00123456', '+001234567891234']) {
    const result = userInput({ ...member, mobile: '  ' + mobile + ' ' })
    expect(result.errors).toEqual({})
    expect(result.changes.mobile).toBe(mobile)
  }
  for (const mobile of ['0123456789', '987654321', '98765432100', '+1234567', '+1234567890123456', '+44-12345678']) {
    expect(userInput({ ...member, mobile }).errors.mobile).toBeTruthy()
  }
})

it('creates with a normalized email and no ID, keeping search, type and sorting on refresh', async () => {
  const user = await start()
  fetch.mockImplementation(async () => success(page()))
  await user.selectOptions(field('Filter by type'), 'admin')
  await user.click(button(/Ascending order/))
  set('Search users', 'arden')
  await waitFor(() => expect(request().query.search).toBe('arden'))
  await create(user)
  fetch.mockResolvedValueOnce(success(other, 201))
  await user.click(button('Create User'))
  expect(request(-2)).toMatchObject({ method: 'POST', path: '/api/users' })
  expect(request(-2).body).toEqual({ email: other.email, mobile: other.mobile, type: 'user', isActive: false })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByText(/User created successfully.*filters may hide/)).toBeTruthy()
  expect(request().query).toMatchObject({ search: 'arden', type: 'admin', sortOrder: 'desc' })
})

it('locks the form immediately against concurrent submissions and unsafe dismissal until creation resolves', async () => {
  const user = await start()
  await create(user)
  const pending = Promise.withResolvers()
  fetch.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(success(page([other])))
  const form = field('Email Address').form
  act(() => { fireEvent.submit(form); fireEvent.submit(form) })
  expect(writes()).toHaveLength(1)
  expect(button('Create User').disabled).toBe(true)
  expect(button('Cancel').disabled).toBe(true)
  expect(button('Close dialog').disabled).toBe(true)
  expect(screen.getByText('Saving user…')).toBeTruthy()
  await user.keyboard('{Escape}')
  fireEvent.click(screen.getByRole('dialog'))
  expect(screen.getByRole('dialog')).toBeTruthy()
  await act(async () => pending.resolve(success(other, 201)))
  expect(screen.getByText('User created successfully.')).toBeTruthy()
  expect(screen.getByText(other.email)).toBeTruthy()
  expect(writes()).toHaveLength(1)
})

it.each(['create', 'edit'])('keeps a duplicate %s draft, focuses email and clears the inline error on correction', async mode => {
  const user = await start()
  if (mode === 'edit') await edit(user)
  else await create(user)
  set('Email Address', 'Birch@example.com')
  set('Mobile Number', '+00012345678')
  set('User Type', 'admin')
  fetch.mockResolvedValueOnce(failure('DUPLICATE_EMAIL', 409))
  await user.click(button(mode === 'edit' ? 'Save Changes' : 'Create User'))
  expect((await screen.findByRole('alert')).textContent).toBe('This email address is already in use.')
  expect(field('Email Address').getAttribute('aria-invalid')).toBe('true')
  expect(document.activeElement).toBe(field('Email Address'))
  expect(field('Email Address').value).toBe('Birch@example.com')
  expect(field('Mobile Number').value).toBe('+00012345678')
  expect(field('User Type').value).toBe('admin')
  expect(request().body.email).toBe(other.email)
  set('Email Address', 'fresh@example.com')
  expect(screen.queryByText(/already in use/)).toBeNull()
  expect(writes()).toHaveLength(1)
})

it('maps server validation errors to their fields without leaking provider messages', async () => {
  const user = await start()
  await create(user)
  fetch.mockResolvedValueOnce(failure('VALIDATION_ERROR', 400, [
    { field: 'mobile', message: 'Check this number.' }, { field: 'email', message: 'Private key details' },
  ]))
  await user.click(button('Create User'))
  expect(await screen.findByText('Check this number.')).toBeTruthy()
  expect(document.activeElement).toBe(field('Mobile Number'))
  expect(screen.queryByText(/Private/i)).toBeNull()
})

it('retrieves the latest read-only details and fetches again when switching to Edit', async () => {
  const user = await start()
  const pending = Promise.withResolvers()
  fetch.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(success({ ...member, mobile: other.mobile }))
  await user.click(button(viewButton))
  expect(request()).toMatchObject({ method: 'GET', path })
  expect(screen.getByText('Loading user…')).toBeTruthy()
  await act(async () => pending.resolve(success({ ...member, email: other.email })))
  const details = within(screen.getByRole('dialog', { name: 'User details' }))
  for (const field of [other.email, member.userId, member.mobile, 'Admin']) expect(details.getByText(field)).toBeTruthy()
  expect(details.queryByRole('textbox')).toBeNull()
  expect(button('Close')).toBeTruthy()
  await user.click(button('Edit'))
  expect((await screen.findByLabelText('Mobile Number')).value).toBe(other.mobile)
  expect(field('Email Address').value).toBe(member.email)
  expect(fetch).toHaveBeenCalledTimes(3)
  expect(request()).toMatchObject({ method: 'GET', path })
})

it('handles a missing record and retries a failed detail read', async () => {
  const user = await start()
  fetch.mockResolvedValueOnce(failure('USER_NOT_FOUND', 404)).mockResolvedValueOnce(success(member))
  await user.click(button(viewButton))
  expect(await screen.findByText('User not found')).toBeTruthy()
  await user.click(button('Try again'))
  expect(await screen.findByText(member.userId)).toBeTruthy()
  await user.click(button('Close'))
  expect(document.activeElement).toBe(button(viewButton))
})

it('aborts pending details on close without replacing the page with a cancellation error', async () => {
  const user = await start()
  fetch.mockReturnValueOnce(new Promise(() => {}))
  await user.click(button(viewButton))
  const read = request()
  await user.keyboard('{Escape}')
  expect(read.signal.aborted).toBe(true)
  expect(screen.queryByRole('alert')).toBeNull()
})

it('does not submit unchanged or normalization-only edits and keeps the existing type', async () => {
  const user = await start()
  await edit(user)
  expect(field('User Type').value).toBe('admin')
  expect(button('Save Changes').disabled).toBe(true)
  set('Email Address', member.email.toUpperCase())
  set('Mobile Number', '  ' + member.mobile)
  fireEvent.submit(field('Email Address').form)
  expect(button('Save Changes').disabled).toBe(true)
  expect(writes()).toHaveLength(0)
})

it('leaves older contact formatting untouched when only the type changes', () => {
  const original = { ...member, email: '  ARDEN@example.com  ', mobile: '+1 202 555 0188' }
  expect(userInput({ ...original, type: 'user' }, original)).toEqual({ changes: { type: 'user' }, errors: {} })
  expect(userInput({ ...original, mobile: '' }, original).errors.mobile).toBeTruthy()
})

it('sends only the changed string through partial PUT and refreshes confirmed data', async () => {
  const user = await start()
  await edit(user)
  const updated = { ...member, mobile: other.mobile }
  set('Mobile Number', other.mobile)
  fetch.mockResolvedValueOnce(success(updated)).mockResolvedValueOnce(success(page([updated])))
  await user.click(button('Save Changes'))
  expect(request(-2)).toMatchObject({ method: 'PUT', path })
  expect(request(-2).body).toEqual({ mobile: other.mobile })
  expect(await screen.findByText('User updated successfully.')).toBeTruthy()
  expect(screen.getByText(other.mobile)).toBeTruthy()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('normalizes changed email and type, keeps the ID immutable and blocks updates if the user vanished', async () => {
  const user = await start()
  await edit(user)
  set('Email Address', 'BIRCH@EXAMPLE.COM')
  set('User Type', 'user')
  fetch.mockResolvedValueOnce(failure('USER_NOT_FOUND', 404))
  await user.click(button('Save Changes'))
  expect(request().body).toEqual({ email: other.email, type: 'user' })
  expect(screen.getByRole('alert').textContent).toContain('no longer exists')
  expect(button('Save Changes').disabled).toBe(true)
  expect(field('Email Address').value).toBe('BIRCH@EXAMPLE.COM')
})

it('identifies the email, focuses Cancel and restores focus without sending DELETE', async () => {
  const user = await start()
  await user.click(button(deleteButton))
  const dialog = screen.getByRole('alertdialog', { name: 'Delete User' })
  expect(dialog.textContent).toContain(member.email)
  expect(document.activeElement).toBe(button('Cancel'))
  await user.keyboard('{Enter}')
  expect(document.activeElement).toBe(button(deleteButton))
  expect(screen.queryByRole('alertdialog')).toBeNull()
  expect(writes()).toHaveLength(0)
})

it('waits for deletion, guards repeated clicks and reloads the previous page after deleting the final row', async () => {
  const user = await start(page([other], { totalItems: 11 }))
  fetch.mockResolvedValueOnce(success(page([member], { page: 2, totalItems: 11 })))
  await user.click(button('Next'))
  await screen.findByText('Page 2 of 2')
  await user.click(button(deleteButton))
  const pending = Promise.withResolvers()
  fetch.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(success(page([other], { totalItems: 10 })))
  await user.dblClick(button('Delete User'))
  expect(request()).toMatchObject({ method: 'DELETE', path })
  expect(button('Delete User').disabled).toBe(true)
  expect(screen.getByText('Deleting user…')).toBeTruthy()
  expect(screen.getByText(member.email)).toBeTruthy()
  await user.keyboard('{Escape}')
  expect(screen.getByRole('alertdialog')).toBeTruthy()
  await act(async () => pending.resolve(success({ id: member.userId, deleted: true })))
  expect(await screen.findByText('User deleted successfully.')).toBeTruthy()
  expect(request().query.page).toBe('1')
  expect(screen.getByText('Page 1 of 1')).toBeTruthy()
  expect(screen.queryByText(member.email)).toBeNull()
  expect(writes()).toHaveLength(1)
})

it('blocks deletion of an assigned user and never mutates tasks', async () => {
  const user = await start()
  fetch.mockResolvedValueOnce(failure('USER_ASSIGNED_TO_TASKS', 409))
  await user.click(button(deleteButton))
  await user.click(button('Delete User'))
  expect(screen.getByRole('alert').textContent).toContain('assigned to one or more tasks')
  expect(button('Delete User').disabled).toBe(true)
  expect(screen.getByText(member.email)).toBeTruthy()
  expect(request()).toMatchObject({ method: 'DELETE', path })
  expect(fetch).toHaveBeenCalledTimes(2)
})

it.each([
  ['DATABASE_READ_ONLY', 403, 'read-only'],
  ['PERMISSION_DENIED', 403, 'access denied'],
  ['DATABASE_UNAVAILABLE', 503, 'database is unavailable'],
  ['RATE_LIMIT_EXCEEDED', 503, 'Request limit reached'],
  ['SCHEMA_MISMATCH', 503, 'database structure'],
])('explains %s, keeps the draft and hides diagnostics', async (code, status, expected) => {
  const user = await start()
  await create(user)
  fetch.mockResolvedValueOnce(failure(code, status))
  await user.click(button('Create User'))
  const message = screen.getByRole('alert').textContent
  expect(message).toContain(expected)
  expect(message).not.toContain('Private diagnostic')
  expect(field('Mobile Number').value.trim()).toBe(other.mobile)
  expect(writes()).toHaveLength(1)
})

it.each(['create', 'edit', 'delete'])('preserves the uncertain %s warning after dismissal and never replays', async mode => {
  const user = await start()
  if (mode === 'create') await create(user)
  if (mode === 'edit') {
    await edit(user)
    set('Mobile Number', other.mobile)
  }
  if (mode === 'delete') await user.click(button(deleteButton))
  fetch.mockResolvedValueOnce(failure('AMBIGUOUS_WRITE_RESULT', 500))
  const submit = button({ create: 'Create User', edit: 'Save Changes', delete: 'Delete User' }[mode])
  await user.click(submit)
  expect(screen.getByRole('alert').textContent).toContain('may have succeeded')
  expect(submit.disabled).toBe(true)
  await user.keyboard('{Escape}')
  expect(screen.getByRole('alert').textContent).toContain('Refresh the user list and verify the record before retrying.')
  expect(screen.queryByText(/successfully/)).toBeNull()
  expect(writes()).toHaveLength(1)
})

it('treats a timed-out PUT as uncertain and blocks a second submission while pending', async () => {
  const user = await start()
  await edit(user)
  set('Mobile Number', other.mobile)
  vi.useFakeTimers()
  fetch.mockImplementationOnce((url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason))
  }))
  fireEvent.click(button('Save Changes'))
  expect(button('Save Changes').disabled).toBe(true)
  fireEvent.submit(field('Mobile Number').form)
  await act(async () => vi.advanceTimersByTimeAsync(20000))
  expect(screen.getByRole('alert').textContent).toContain('may have succeeded')
  expect(button('Save Changes').disabled).toBe(true)
  expect(writes()).toHaveLength(1)
})

it.each(['network loss', 'malformed confirmation'])('does not claim success or replay after %s', async reason => {
  const user = await start()
  await create(user)
  if (reason === 'network loss') fetch.mockRejectedValueOnce(new Error('disconnected'))
  else fetch.mockResolvedValueOnce(success({}, 201))
  await user.click(button('Create User'))
  expect(screen.getByRole('alert').textContent).toContain('may have succeeded')
  expect(button('Create User').disabled).toBe(true)
  expect(writes()).toHaveLength(1)
})
