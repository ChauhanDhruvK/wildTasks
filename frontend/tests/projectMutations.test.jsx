import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { projectInput, displayDate } from '../src/components/projects/projectFields'
import { project, button, field, start, page, success, failure, request } from './projectFixture'

const path = '/api/projects/' + project.projectId
const newProject = {
  projectName: 'Maple grove', status: 'Yet to start', startDate: '2028-04-11', endDate: '2028-04-11',
}
const created = { ...newProject, projectId: '00000000-0000-4000-8000-000000000080' }
const set = (label, value) => fireEvent.change(field(label), { target: { value } })

function fillNew() {
  set('Project Name', '  Maple grove  ')
  set('Start Date', newProject.startDate)
  set('End Date', newProject.endDate)
}

async function edit(user) {
  fetch.mockResolvedValueOnce(success(project))
  await user.click(button('Edit Willow survey'))
  await screen.findByLabelText('Project Name')
}

it('focuses the create form, validates required fields, and restores focus on Escape', async () => {
  const user = await start()
  const open = button('New Project')
  await user.click(open)
  const dialog = screen.getByRole('dialog', { name: 'New Project' })
  expect(dialog.getAttribute('aria-modal')).toBe('true')
  expect(document.activeElement).toBe(field('Project Name'))
  expect(field('Status').value).toBe('Yet to start')
  set('Project Name', '   ')
  await user.click(button('Create Project'))
  expect(field('Project Name').getAttribute('aria-invalid')).toBe('true')
  expect(screen.getByText('Enter a valid start date.')).toBeTruthy()
  expect(screen.getByText('Enter a valid end date.')).toBeTruthy()
  expect(fetch).toHaveBeenCalledTimes(1)
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(open)
})

it('enforces the trimmed name limit and inclusive date range before sending anything', async () => {
  const user = await start()
  await user.click(button('New Project'))
  fillNew()
  set('Project Name', 'x'.repeat(151))
  set('End Date', '2028-04-10')
  await user.click(button('Create Project'))
  expect(screen.getByText('Use at most 150 characters.')).toBeTruthy()
  expect(screen.getByText(/End date must be/)).toBeTruthy()
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('validates real ISO calendar dates and exact statuses, retaining date-only semantics', () => {
  const { errors } = projectInput({ ...project, startDate: '2027-02-29', endDate: '10/03/2028', status: 'Done' })
  expect(Object.keys(errors).sort()).toEqual(['endDate', 'startDate', 'status'])
  expect(projectInput({ ...newProject, projectName: ' ' + 'a'.repeat(150) }).errors).toEqual({})
  expect(displayDate('2028-02-29')).toBe('29 Feb 2028')
  expect(displayDate('2027-02-29')).toBe('—')
})

it('creates a trimmed same-day project without an ID, keeps filters and reloads', async () => {
  const user = await start()
  fetch.mockResolvedValueOnce(success(page([]))).mockResolvedValueOnce(success(page([])))
  await user.selectOptions(field('Filter by status'), 'Completed')
  await user.selectOptions(field('Sort by'), 'endDate')
  set('Search projects', 'forest')
  await waitFor(() => expect(request().query.search).toBe('forest'))
  fetch.mockResolvedValueOnce(success(created, 201)).mockResolvedValueOnce(success(page([])))
  await user.click(button('New Project'))
  fillNew()
  await user.click(button('Create Project'))
  expect(request(-2)).toMatchObject({ method: 'POST', path: '/api/projects' })
  expect(request(-2).body).toEqual(newProject)
  expect(request().query).toMatchObject({ search: 'forest', status: 'Completed', sortBy: 'endDate' })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByText(/Project created successfully/).textContent).toContain('filters may hide')
  await user.click(button('Dismiss notification'))
  expect(screen.queryByText(/Project created successfully/)).toBeNull()
})

it('prevents duplicate creates and dismissal while the server is confirming a write', async () => {
  const user = await start()
  const pending = Promise.withResolvers()
  fetch.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(success(page([created])))
  await user.click(button('New Project'))
  fillNew()
  const submit = button('Create Project')
  await user.dblClick(submit)
  fireEvent.submit(submit.form)
  expect(submit.disabled).toBe(true)
  expect(screen.getByText('Saving project…')).toBeTruthy()
  await user.keyboard('{Escape}')
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(fetch).toHaveBeenCalledTimes(2)
  await act(async () => pending.resolve(success(created, 201)))
  expect(await screen.findByText('Maple grove')).toBeTruthy()
  expect(fetch.mock.calls.filter(([, options]) => options.method === 'POST')).toHaveLength(1)
})

it('shows API validation details at the correct field and retains the entered values', async () => {
  const user = await start()
  await user.click(button('New Project'))
  fillNew()
  fetch.mockResolvedValueOnce(failure('VALIDATION_ERROR', 400, [{ field: 'projectName', message: 'Choose a project name.' }]))
  await user.click(button('Create Project'))
  expect(await screen.findByText('Choose a project name.')).toBeTruthy()
  expect(field('Project Name').getAttribute('aria-invalid')).toBe('true')
  expect(field('Start Date').value).toBe('2028-04-11')
})

it('loads current read-only detail by ID, then reads again before editing', async () => {
  const user = await start()
  const pending = Promise.withResolvers()
  fetch.mockReturnValueOnce(pending.promise)
  await user.click(button('View Willow survey'))
  expect(screen.getByText('Loading project…')).toBeTruthy()
  expect(request()).toMatchObject({ method: 'GET', path })
  await act(async () => pending.resolve(success({ ...project, projectName: 'Updated remotely' })))
  const details = within(screen.getByRole('dialog', { name: 'Project details' }))
  expect(details.getByText('Updated remotely')).toBeTruthy()
  expect(details.getByText(project.projectId)).toBeTruthy()
  expect(details.getByText('In progress')).toBeTruthy()
  expect(details.getByText('29 Feb 2028')).toBeTruthy()
  expect(details.getByText('10 Mar 2028')).toBeTruthy()
  expect(details.queryByRole('textbox')).toBeNull()
  fetch.mockResolvedValueOnce(success({ ...project, projectName: 'Newest name' }))
  await user.click(details.getByText('Edit'))
  expect(request()).toMatchObject({ method: 'GET', path })
  expect(fetch).toHaveBeenCalledTimes(3)
  expect(field('Project Name').value).toBe('Newest name')
  await user.click(button('Cancel'))
  expect(document.activeElement).toBe(button('View Willow survey'))
})

it('cancels pending details when closing the dialog', async () => {
  const user = await start()
  fetch.mockReturnValueOnce(new Promise(() => {}))
  await user.click(button('View Willow survey'))
  const { signal } = request()
  await user.keyboard('{Escape}')
  expect(signal.aborted).toBe(true)
})

it('reports missing details and retries the read on demand', async () => {
  const user = await start()
  fetch.mockResolvedValueOnce(failure('PROJECT_NOT_FOUND', 404)).mockResolvedValueOnce(success(project))
  await user.click(button('View Willow survey'))
  expect(await screen.findByText('Project not found')).toBeTruthy()
  await user.click(button('Try again'))
  expect(await screen.findByText(project.projectId)).toBeTruthy()
  await user.click(button('Close'))
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('blocks an unchanged edit and sends only changed writable fields', async () => {
  const user = await start()
  await edit(user)
  expect(field('Start Date').value).toBe(project.startDate)
  expect(field('End Date').value).toBe(project.endDate)
  expect(screen.queryByLabelText('Project ID')).toBeNull()
  set('Project Name', '  Willow survey ')
  const submit = button('Save Changes')
  expect(submit.disabled).toBe(true)
  fireEvent.submit(submit.form)
  expect(fetch).toHaveBeenCalledTimes(2)
  const updated = { ...project, status: 'Completed' }
  fetch.mockResolvedValueOnce(success(updated)).mockResolvedValueOnce(success(page([updated])))
  await user.selectOptions(field('Status'), 'Completed')
  await user.click(submit)
  expect(request(-2)).toMatchObject({ method: 'PUT', path })
  expect(request(-2).body).toEqual({ status: 'Completed' })
  expect(request().method).toBe('GET')
  expect(screen.getByText('Project updated successfully.')).toBeTruthy()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('keeps the draft and explains a linked task date conflict', async () => {
  const user = await start()
  await edit(user)
  set('End Date', '2028-03-01')
  fetch.mockResolvedValueOnce(failure('PROJECT_DATE_CONFLICT', 409))
  await user.click(button('Save Changes'))
  expect(screen.getByRole('alert').textContent).toContain('include all associated tasks')
  expect(field('End Date').value).toBe('2028-03-01')
  expect(request().body).toEqual({ endDate: '2028-03-01' })
  expect(fetch).toHaveBeenCalledTimes(3)
})

it('names the project and allows cancelling deletion without a write', async () => {
  const user = await start()
  const remove = button('Delete Willow survey')
  await user.click(remove)
  const dialog = screen.getByRole('alertdialog', { name: 'Delete Project' })
  expect(dialog.textContent).toContain('Willow survey')
  expect(document.activeElement).toBe(button('Cancel'))
  await user.click(button('Cancel'))
  expect(document.activeElement).toBe(remove)
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('waits for deletion, blocks duplicates and reloads the nearest page', async () => {
  const user = await start(page([project], { totalItems: 11 }))
  fetch.mockResolvedValueOnce(success(page([project], { totalItems: 11, page: 2 })))
  await user.click(button('Next'))
  await screen.findByText('Page 2 of 2')
  await user.click(button('Delete Willow survey'))
  const pending = Promise.withResolvers()
  fetch.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(success(page([created], { totalItems: 10 })))
  await user.dblClick(button('Delete Project'))
  expect(request()).toMatchObject({ method: 'DELETE', path })
  expect(button('Delete Project').disabled).toBe(true)
  expect(screen.getByText('Deleting project…')).toBeTruthy()
  expect(screen.getByText(project.projectName)).toBeTruthy()
  expect(fetch).toHaveBeenCalledTimes(3)
  await act(async () => pending.resolve(success({ id: project.projectId, deleted: true })))
  expect(await screen.findByText('Project deleted successfully.')).toBeTruthy()
  expect(screen.getByText('Page 1 of 1')).toBeTruthy()
  expect(request().query.page).toBe('1')
  expect(screen.queryByText(project.projectName)).toBeNull()
})

it('blocks a task-linked deletion without touching tasks or removing the displayed row', async () => {
  const user = await start()
  fetch.mockResolvedValueOnce(failure('PROJECT_HAS_TASKS', 409))
  await user.click(button('Delete Willow survey'))
  await user.click(button('Delete Project'))
  expect(screen.getByRole('alert').textContent).toContain('Cannot delete a project with associated tasks')
  expect(button('Delete Project').disabled).toBe(true)
  expect(screen.getByText(project.projectName)).toBeTruthy()
  expect(fetch).toHaveBeenCalledTimes(2)
})

it.each([
  ['DATABASE_READ_ONLY', 403, 'read-only'],
  ['PERMISSION_DENIED', 403, 'access denied'],
  ['DATABASE_UNAVAILABLE', 503, 'database is unavailable'],
  ['RATE_LIMIT_EXCEEDED', 503, 'Request limit reached'],
])('handles %s without leaking provider details or discarding input', async (code, status, expected) => {
  const user = await start()
  await user.click(button('New Project'))
  fillNew()
  fetch.mockResolvedValueOnce(failure(code, status))
  await user.click(button('Create Project'))
  const alert = screen.getByRole('alert')
  expect(alert.textContent).toContain(expected)
  expect(alert.textContent).not.toContain('Private diagnostic')
  expect(field('Start Date').value).toBe(newProject.startDate)
  expect(fetch).toHaveBeenCalledTimes(2)
})

it.each(['create', 'edit', 'delete'])('protects an ambiguous %s and retains guidance after dismissal', async mode => {
  const user = await start()
  if (mode === 'edit') {
    await edit(user)
    set('Project Name', 'Willow')
  } else if (mode === 'create') {
    await user.click(button('New Project'))
    fillNew()
  } else await user.click(button('Delete Willow survey'))
  fetch.mockResolvedValueOnce(failure('AMBIGUOUS_WRITE_RESULT', 500))
  const submit = button({ create: 'Create Project', edit: 'Save Changes', delete: 'Delete Project' }[mode])
  await user.click(submit)
  expect(screen.getByRole('alert').textContent).toContain('may have succeeded')
  expect(submit.disabled).toBe(true)
  await user.keyboard('{Escape}')
  expect(screen.getByRole('alert').textContent).toContain('verify the project before retrying')
  expect(fetch.mock.calls.filter(([, options]) => options.method !== 'GET')).toHaveLength(1)
  expect(screen.queryByText(/successfully/)).toBeNull()
})

it('treats a timed-out write as uncertain and never replays it', async () => {
  const user = await start()
  await user.click(button('New Project'))
  fillNew()
  vi.useFakeTimers()
  fetch.mockImplementationOnce((url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason))
  }))
  fireEvent.click(button('Create Project'))
  await act(async () => vi.advanceTimersByTimeAsync(30000))
  expect(screen.getByRole('alert').textContent).toContain('may have succeeded')
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('keeps an edit open if the project disappears between reading and saving', async () => {
  const user = await start()
  await edit(user)
  set('Project Name', 'Revised survey')
  fetch.mockResolvedValueOnce(failure('PROJECT_NOT_FOUND', 404))
  await user.click(button('Save Changes'))
  expect(screen.getByRole('alert').textContent).toContain('no longer exists')
  expect(field('Project Name').value).toBe('Revised survey')
  expect(button('Save Changes').disabled).toBe(true)
})

it('does not assume success after a malformed create confirmation', async () => {
  const user = await start()
  await user.click(button('New Project'))
  fillNew()
  fetch.mockResolvedValueOnce(success({}, 201))
  await user.click(button('Create Project'))
  expect(screen.getByRole('alert').textContent).toContain('may have succeeded')
  expect(button('Create Project').disabled).toBe(true)
  expect(fetch).toHaveBeenCalledTimes(2)
})
