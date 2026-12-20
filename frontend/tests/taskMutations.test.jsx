import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { id, task, path, project, nextProject, ada, ben, button, field, set, start, page,
  success, failure, last, edit, dialog, fill } from './taskFixture'

const created = {
  ...task, taskId: id(6), taskName: 'Pond count', desc: '', taskType: 'Habitat',
  startDate: project.endDate, endDate: project.endDate, taskFreq: 'Weekly', userIds: [],
  taskStatus: 'Yet to start', taskCompletedPercentage: 0,
}
const complete = { ...task, taskStatus: 'Completed', taskCompletedPercentage: 100 }
const percent = 'Completion Percentage'
const viewButton = 'View ' + task.taskName
const deleteButton = 'Delete ' + task.taskName

it('focuses the create form, links required errors and restores focus on Escape', async () => {
  const { user, api } = await start()
  const open = button('New Task')
  await user.click(open)
  expect(screen.getByRole('dialog', { name: 'New Task' }).getAttribute('aria-modal')).toBe('true')
  expect(document.activeElement).toBe(field('Task Name'))
  expect(field('Task Status').value).toBe('Yet to start')
  expect(field(percent).value).toBe('0')
  expect(screen.queryByLabelText('Task ID')).toBeNull()
  await user.click(button('Create Task'))
  for (const key of ['Task Name', 'Task Type', 'Project', 'Start Date', 'End Date', 'Task Frequency']) {
    const control = field(key)
    expect(control.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(control.getAttribute('aria-describedby')).textContent).toBeTruthy()
  }
  expect(api.write).not.toHaveBeenCalled()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(open)
})

it('creates a trimmed same-day task without an ID or assignees, preserves filters and refreshes', async () => {
  const { api, user } = await start({ users: [] })
  await user.selectOptions(field('Filter by frequency'), 'Daily')
  await user.click(button(/Ascending order/))
  await user.click(button('New Task'))
  expect(screen.getByText(/No users available/)).toBeTruthy()
  fill()
  api.write.mockReturnValueOnce(success(created, 201))
  await user.click(button('Create Task'))
  const { taskId, ...body } = created
  expect(last(api.write)).toMatchObject({ method: 'POST', path: '/api/tasks', cache: 'no-store' })
  expect(last(api.write).body).toEqual(body)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(await screen.findByText(/Task created successfully.*filters may hide/)).toBeTruthy()
  expect(last(api.tasks).query).toMatchObject({ taskFreq: 'Daily', sortOrder: 'desc' })
})

it('keeps multiple selected users when searching by email and mobile and prevents duplicates', async () => {
  const { api, user } = await start()
  await user.click(button('New Task'))
  fill()
  set('Search users', 'ADA@')
  await user.click(field(ada.email))
  expect(button('Remove ' + ada.email)).toBeTruthy()
  set('Search users', '50142')
  expect(button('Remove ' + ada.email)).toBeTruthy()
  await user.click(field(ben.email))
  set('Search users', '')
  expect(field(ada.email).checked).toBe(true)
  await user.click(field(ada.email))
  expect(screen.queryByRole('button', { name: 'Remove ' + ada.email })).toBeNull()
  await user.click(field(ada.email))
  api.write.mockReturnValueOnce(success({ ...created, userIds: [ben.userId, ada.userId] }, 201))
  await user.click(button('Create Task'))
  expect(last(api.write).body.userIds).toEqual([ben.userId, ada.userId])
  expect(api.users).toHaveBeenCalledTimes(1)
})

it('synchronously blocks duplicate creates, dismissal and cancellation while awaiting success', async () => {
  const { api, user } = await start()
  const pending = Promise.withResolvers()
  api.write.mockReturnValueOnce(pending.promise)
  await user.click(button('New Task'))
  fill()
  const form = field('Task Name').form
  act(() => { fireEvent.submit(form); fireEvent.submit(form) })
  expect(screen.getByText('Saving task…')).toBeTruthy()
  expect(button('Cancel').disabled).toBe(true)
  expect(button('Close dialog').disabled).toBe(true)
  expect(button('Create Task').disabled).toBe(true)
  await user.keyboard('{Escape}')
  fireEvent.click(screen.getByRole('dialog'))
  expect(screen.getByRole('dialog')).toBeTruthy()
  await act(async () => pending.resolve(success(created, 201)))
  expect(screen.getByText('Task created successfully.')).toBeTruthy()
  expect(api.write).toHaveBeenCalledTimes(1)
})

it('loads fresh details with all fields and reloads when switching to Edit', async () => {
  const { api, user } = await start()
  const pending = Promise.withResolvers()
  api.detail.mockReturnValueOnce(pending.promise)
  await user.click(button(viewButton))
  expect(last(api.detail)).toMatchObject({ method: 'GET', path })
  expect(screen.getByText('Loading task…')).toBeTruthy()
  await act(async () => pending.resolve(success({ ...task, taskName: 'Fresh name' })))
  for (const label of ['Fresh name', task.taskId, task.desc, task.taskType, project.projectName, ada.email, ben.email,
    task.taskFreq, task.taskStatus, '35%', '10 Feb 2028', '20 Feb 2028']) {
    expect(dialog().getByText(label)).toBeTruthy()
  }
  expect(dialog().getByRole('progressbar').value).toBe(35)
  expect(dialog().queryByRole('textbox')).toBeNull()
  await user.click(button('Edit'))
  expect((await screen.findByLabelText('Task Name')).value).toBe(task.taskName)
  expect(api.detail).toHaveBeenCalledTimes(2)
})

it('explains a missing task, offers a read retry and aborts a later read on dismissal', async () => {
  const { api, user } = await start()
  api.detail.mockReturnValueOnce(failure('TASK_NOT_FOUND', 404))
  await user.click(button(viewButton))
  expect(await screen.findByText('Task not found')).toBeTruthy()
  await user.click(button('Try again'))
  expect(await screen.findByText(task.taskId)).toBeTruthy()
  await user.click(button('Close'))
  expect(document.activeElement).toBe(button(viewButton))
  api.detail.mockReturnValueOnce(new Promise(() => {}))
  await user.click(button(viewButton))
  await user.keyboard('{Escape}')
  expect(last(api.detail).signal.aborted).toBe(true)
})

it('skips unchanged edits and submits only changed text and frequency after reassignment in another order', async () => {
  const { api, user } = await start()
  await edit(user)
  await user.click(button('Remove ' + ada.email))
  await user.click(field(ada.email))
  set('Task Name', '  ' + task.taskName + '  ')
  expect(button('Save Changes').disabled).toBe(true)
  fireEvent.submit(field('Task Name').form)
  expect(api.write).not.toHaveBeenCalled()
  set('Description', '  Check again  ')
  set('Task Frequency', 'Yearly')
  api.write.mockReturnValueOnce(success({ ...task, desc: 'Check again', taskFreq: 'Yearly' }))
  await user.click(button('Save Changes'))
  expect(last(api.write)).toMatchObject({ method: 'PUT', path })
  expect(last(api.write).body).toEqual({ desc: 'Check again', taskFreq: 'Yearly' })
  expect(await screen.findByText('Task updated successfully.')).toBeTruthy()
  expect(api.tasks).toHaveBeenCalledTimes(2)
})

it.each([['Remove ' + ada.email, [ben.userId]], ['Clear assignments', []]])(
  'sends an explicit replacement array after %s', async (action, userIds) => {
    const { api, user } = await start()
    await edit(user)
    await user.click(button(action))
    api.write.mockReturnValueOnce(success({ ...task, userIds }))
    await user.click(button('Save Changes'))
    expect(last(api.write).body).toEqual({ userIds })
  })

it('requires an explicit decision about missing assignees rather than silently dropping them', async () => {
  const { user, api } = await start({ users: [ada] })
  await edit(user)
  set('Task Type', 'Walk')
  await user.click(button('Save Changes'))
  expect(await dialog().findByText(/assigned users are unavailable/)).toBeTruthy()
  expect(api.write).not.toHaveBeenCalled()
  await user.click(button(/Remove Unavailable user/))
  await user.click(button('Save Changes'))
  expect(last(api.write).body).toEqual({ userIds: [ada.userId], taskType: 'Walk' })
})

it('revalidates both unchanged dates on project reassignment, then permits inclusive bounds', async () => {
  const { api, user } = await start()
  await edit(user)
  set('Project', nextProject.projectId)
  for (const [label, value] of [['Start Date', task.startDate], ['End Date', task.endDate]]) {
    expect(field(label).value).toBe(value)
    expect(field(label).min).toBe(nextProject.startDate)
    expect(field(label).max).toBe(nextProject.endDate)
    expect(field(label).getAttribute('aria-invalid')).toBe('true')
  }
  await user.click(button('Save Changes'))
  expect(api.write).not.toHaveBeenCalled()
  set('Start Date', nextProject.startDate)
  set('End Date', nextProject.endDate)
  await user.click(button('Save Changes'))
  expect(last(api.write).body).toEqual({
    projectId: nextProject.projectId, startDate: nextProject.startDate, endDate: nextProject.endDate,
  })
})

it('keeps completion numeric and rejects fractional values in the form', async () => {
  const { api, user } = await start()
  await edit(user)
  set(percent, '55.75')
  await user.click(button('Save Changes'))
  expect(screen.getByText(/whole percentage/)).toBeTruthy()
  expect(api.write).not.toHaveBeenCalled()
  set(percent, '75')
  await user.click(button('Save Changes'))
  expect(last(api.write).body).toEqual({ taskCompletedPercentage: 75 })
})

it('keeps selected status and completion consistent including resetting to zero', async () => {
  const { api, user } = await start()
  await edit(user)
  set('Task Status', 'Completed')
  expect(field(percent).value).toBe('100')
  set(percent, '0')
  expect(field('Task Status').value).toBe('Yet to start')
  set(percent, '15')
  expect(field('Task Status').value).toBe('In progress')
  set('Task Status', 'Hold')
  set(percent, '75')
  expect(field('Task Status').value).toBe('Hold')
  set(percent, '100')
  expect(field('Task Status').value).toBe('Completed')
  await user.click(button('Save Changes'))
  expect(last(api.write).body).toEqual({ taskStatus: 'Completed', taskCompletedPercentage: 100 })
})

it.each(['In progress', 'Hold'])('requires an explicit percentage for reopening into %s', async status => {
  const { user, api } = await start()
  api.detail.mockReturnValueOnce(success(complete))
  await edit(user)
  set('Task Status', status)
  expect(field(percent).value).toBe('')
  await user.click(button('Save Changes'))
  expect(api.write).not.toHaveBeenCalled()
  set(percent, '60')
  await user.click(button('Save Changes'))
  expect(last(api.write).body).toEqual({ taskStatus: status, taskCompletedPercentage: 60 })
})

it('names the selected task, focuses Cancel first and returns focus without a deletion', async () => {
  const { user, api } = await start()
  await user.click(button(deleteButton))
  expect(screen.getByRole('alertdialog', { name: 'Delete Task' }).textContent).toContain(task.taskName)
  expect(document.activeElement).toBe(button('Cancel'))
  await user.keyboard('{Enter}')
  expect(document.activeElement).toBe(button(deleteButton))
  expect(api.write).not.toHaveBeenCalled()
})

it('awaits one confirmed delete before changing rows and moves to the previous page', async () => {
  const { user, api } = await start()
  api.tasks.mockReturnValueOnce(success(page([created], { totalItems: 11 })))
    .mockReturnValueOnce(success(page([task], { page: 2, totalItems: 11 })))
    .mockReturnValueOnce(success(page([created], { totalItems: 10 })))
  await user.click(button('Refresh tasks'))
  await user.click(button('Next'))
  await screen.findByText('Page 2 of 2')
  await user.click(button(deleteButton))
  const pending = Promise.withResolvers()
  api.write.mockReturnValueOnce(pending.promise)
  await user.dblClick(button('Delete Task'))
  expect(last(api.write)).toMatchObject({ method: 'DELETE', path })
  expect(screen.getByText('Deleting task…')).toBeTruthy()
  expect(screen.getByText(task.taskName)).toBeTruthy()
  expect(button('Delete Task').disabled).toBe(true)
  await user.keyboard('{Escape}')
  expect(screen.getByRole('alertdialog')).toBeTruthy()
  await act(async () => pending.resolve(success({ id: task.taskId, deleted: true })))
  expect(await screen.findByText('Task deleted successfully.')).toBeTruthy()
  expect(last(api.tasks).query.page).toBe('1')
  expect(screen.getByText('Page 1 of 1')).toBeTruthy()
  expect(screen.queryByText(task.taskName)).toBeNull()
  expect(api.write).toHaveBeenCalledTimes(1)
})

it.each([
  ['PROJECT_NOT_FOUND', 404, 'project no longer exists'],
  ['ASSIGNED_USER_NOT_FOUND', 404, 'assigned users are no longer available'],
  ['TASK_DATE_OUTSIDE_PROJECT', 400, 'within the selected project dates'],
  ['TASK_PROGRESS_CONFLICT', 400, 'completion percentage do not agree'],
  ['TASK_NOT_FOUND', 404, 'task no longer exists'],
  ['DATABASE_READ_ONLY', 403, 'read-only'],
  ['PERMISSION_DENIED', 403, 'access denied'],
  ['DATABASE_UNAVAILABLE', 503, 'database is unavailable'],
  ['RATE_LIMIT_EXCEEDED', 503, 'Request limit reached'],
  ['SCHEMA_MISMATCH', 503, 'database structure'],
])('safely reports %s and preserves the edit draft', async (code, status, message) => {
  const { api, user } = await start()
  api.write.mockReturnValueOnce(failure(code, status))
  await edit(user)
  set('Task Name', 'Updated')
  await user.click(button('Save Changes'))
  await waitFor(() => expect(screen.getByRole('dialog').textContent).toContain(message))
  expect(field('Task Name').value).toBe('Updated')
  expect(screen.queryByText('Private diagnostic')).toBeNull()
  expect(api.write).toHaveBeenCalledTimes(1)
  if (code === 'PROJECT_NOT_FOUND') {
    await user.click(button('Refresh projects and users'))
    expect(api.projects).toHaveBeenCalledTimes(2)
    expect(field('Task Name').value).toBe('Updated')
  }
})

it('associates backend validation with a field and keeps a rejected draft', async () => {
  const { api, user } = await start()
  api.write.mockReturnValueOnce(failure('VALIDATION_ERROR', 400, [{ field: 'taskType', message: 'Review this type.' }]))
  await edit(user)
  set('Task Type', 'Inspection')
  await user.click(button('Save Changes'))
  expect(await screen.findByText('Review this type.')).toBeTruthy()
  expect(document.activeElement).toBe(field('Task Type'))
  expect(field('Task Type').value).toBe('Inspection')
})

it.each(['create', 'edit', 'delete'])('keeps an ambiguous %s warning after dismissal and never replays', async mode => {
  const { api, user } = await start()
  if (mode === 'create') {
    await user.click(button('New Task'))
    fill()
  } else if (mode === 'edit') {
    await edit(user)
    set('Task Name', 'Edited')
  } else await user.click(button(deleteButton))
  api.write.mockReturnValueOnce(failure('AMBIGUOUS_WRITE_RESULT', 500))
  const submit = button({ create: 'Create Task', edit: 'Save Changes', delete: 'Delete Task' }[mode])
  await user.click(submit)
  expect(screen.getByRole('alert').textContent).toContain('may have succeeded')
  expect(submit.disabled).toBe(true)
  await user.keyboard('{Escape}')
  expect(screen.getByRole('alert').textContent).toContain('Refresh the task list and verify the record before retrying.')
  expect(api.write).toHaveBeenCalledTimes(1)
  expect(screen.queryByText(/successfully/)).toBeNull()
})

it('locks a pending edit and treats a timeout as uncertain', async () => {
  const { api, user } = await start()
  await edit(user)
  set('Task Type', 'Inspection')
  vi.useFakeTimers()
  api.write.mockImplementationOnce(({ signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason))
  }))
  fireEvent.click(button('Save Changes'))
  expect(button('Save Changes').disabled).toBe(true)
  expect(button('Cancel').disabled).toBe(true)
  await act(async () => vi.advanceTimersByTimeAsync(15000))
  expect(screen.getByRole('alert').textContent).toContain('may have succeeded')
  expect(button('Save Changes').disabled).toBe(true)
  expect(api.write).toHaveBeenCalledTimes(1)
})
