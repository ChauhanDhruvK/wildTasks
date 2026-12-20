import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { button, click, field, set, open, fill, log, body, writes, page, failure, success, setup } from './logFixture'

const submit = () => fireEvent.submit(field('Division').form)
const save = () => click('Save Changes')

it('focuses the creation form, associates field errors and restores focus on Escape', async () => {
  await open('New')
  expect(document.activeElement).toBe(field('Division'))
  submit()
  for (const key of ['Division', 'Range', 'Round', 'Beat', 'Description', 'Log Type']) {
    expect(field(key).getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(field(key).getAttribute('aria-describedby')).textContent).toBeTruthy()
  }
  fireEvent.keyDown(field('Division'), { key: 'Escape' })
  expect(document.activeElement).toBe(button('New Field Log'))
  expect(writes()).toHaveLength(0)
})

it('creates a numeric pair with zero, trims text, keeps leading zeros and preserves filters', async () => {
  await open('New')
  click('Cancel')
  set('Filter by Division', log.div)
  click('Apply filters')
  await screen.findByText(log.logType)
  click('New Field Log')
  fill()
  set('Division', ' Willow ')
  fetch.mockResolvedValueOnce(success(log, 201))
  submit()
  await screen.findByText(/Field log created successfully.*filters/)
  const { id, ...fields } = log
  expect(body()).toEqual(fields)
  expect(writes()[0].method).toBe('POST')
  await waitFor(() => expect(fetch.mock.calls.at(-1)[0].searchParams.get('div')).toBe(log.div))
})

it('blocks invalid pairs and embedded credentials while retaining the draft', async () => {
  await open('New')
  fill()
  set('Longitude', '')
  set('Photo URL', 'https://name@example.com')
  submit()
  expect(screen.getByText(/Enter both latitude/)).toBeTruthy()
  expect(screen.getByText(/Enter a valid HTTP/)).toBeTruthy()
  expect(field('Survey Number').value).toBe('0012')
  expect(writes()).toHaveLength(0)
})

it('loads all details, protects the photo link, copies coordinates and fetches fresh data on Edit', async () => {
  await open('View')
  await screen.findByText(log.id)
  for (const value of [log.desc, log.photo, '0, -12.3']) expect(screen.getByText(value)).toBeTruthy()
  const link = screen.getByRole('link', { name: 'Open Photo Link' })
  expect(link.href).toBe(log.photo)
  expect(link.rel).toBe('noopener noreferrer')
  expect(link.getAttribute('referrerpolicy')).toBe('no-referrer')
  const writeText = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValueOnce()
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  click('Copy Coordinates')
  await screen.findByText(/Copy unavailable/)
  click('Copy Coordinates')
  await screen.findByText('Coordinates copied.')
  expect(writeText).toHaveBeenCalledWith('0, -12.3')
  fetch.mockResolvedValueOnce(success({ ...log, surveyno: '00047' }))
  click('Edit')
  expect((await screen.findByLabelText('Survey Number')).value).toBe('00047')
  expect(fetch.mock.calls.at(-1)[0].pathname).toBe('/api/logs/' + log.id)
})

it('retries a missing read and displays missing evidence without external requests', async () => {
  fetch.mockResolvedValueOnce(page()).mockResolvedValueOnce(failure('LOG_NOT_FOUND', 404))
  await open('View')
  await screen.findByText('Field log not found')
  fetch.mockResolvedValueOnce(success({ ...log, lat: '', long: '', photo: '' }))
  click('Try again')
  await screen.findByText('Location not recorded')
  expect(screen.queryByRole('link')).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(3)
})

it.each([
  ['unrelated text', { Beat: 'North' }, { beat: 'North' }],
  ['survey number', { 'Survey Number': '00047' }, { surveyno: '00047' }],
  ['one coordinate', { Latitude: '-15.125' }, { lat: -15.125, long: log.long }],
  ['pair clearing', { Latitude: '', Longitude: '' }, { lat: '', long: '' }],
  ['optional clearing', { Village: '', 'Survey Number': '', 'Log Subtype': '', 'Photo URL': '' },
    { village: '', surveyno: '', logSubType: '', photo: '' }],
])('skips unchanged PUTs and sends only %s', async (_, fields, expected) => {
  await open('Edit')
  expect(button('Save Changes').disabled).toBe(true)
  submit()
  expect(writes()).toHaveLength(0)
  for (const [key, value] of Object.entries(fields)) set(key, value)
  fetch.mockResolvedValueOnce(success({ ...log, ...expected }))
  save()
  await screen.findByText('Field log updated successfully.')
  expect(writes()[0].method).toBe('PUT')
  expect(body()).toEqual(expected)
})

it('identifies the log, initially focuses Cancel and cancels without deleting', async () => {
  await open('Delete')
  expect(screen.getByRole('alertdialog').textContent).toContain('Forest Survey · Birch · Survey 0012')
  expect(document.activeElement).toBe(button('Cancel'))
  click('Cancel')
  expect(writes()).toHaveLength(0)
})

it('waits for one confirmed deletion and corrects an empty last page', async () => {
  fetch.mockResolvedValueOnce(page([log], 1, 11)).mockResolvedValueOnce(page([log], 2, 11))
  setup()
  await screen.findByText('Page 1 of 2')
  click('Next')
  await screen.findByText('Page 2 of 2')
  click(/^Delete Forest/)
  const pending = Promise.withResolvers()
  fetch.mockReturnValueOnce(pending.promise)
  click('Delete Field Log')
  click('Delete Field Log')
  expect(screen.getByText(log.logType)).toBeTruthy()
  expect(writes().map(r => r.method)).toEqual(['DELETE'])
  pending.resolve(success({ deleted: true, id: log.id }))
  await screen.findByText('Field log deleted successfully.')
  await screen.findByText('Page 1 of 1')
  expect(fetch.mock.calls.at(-1)[0].searchParams.get('page')).toBe('1')
})

it.each([
  ['DATABASE_READ_ONLY', 403, /read-only/], ['PERMISSION_DENIED', 403, /access denied/],
  ['DATABASE_UNAVAILABLE', 503, /database is unavailable/], ['RATE_LIMIT_EXCEEDED', 503, /limit reached/],
  ['SCHEMA_MISMATCH', 503, /structure needs attention/], ['LOG_NOT_FOUND', 404, /no longer exists/],
])('keeps the draft and safely explains %s', async (code, status, message) => {
  await open('Edit')
  set('Beat', 'South')
  fetch.mockResolvedValueOnce(failure(code, status))
  save()
  await screen.findByText(message)
  expect(field('Beat').value).toBe('South')
  expect(screen.queryByText(/private diagnostic/)).toBeNull()
})

it('associates server validation with the coordinate field', async () => {
  await open('Edit')
  set('Latitude', '40')
  fetch.mockResolvedValueOnce(failure('VALIDATION_ERROR', 400, [{ field: 'lat', message: 'Review coordinates.' }]))
  save()
  await screen.findByText('Review coordinates.')
  expect(document.activeElement).toBe(field('Latitude'))
})

it.each(['New', 'Edit', 'Delete'])('blocks duplicate %s submissions and keeps uncertain warnings after dismissal', async mode => {
  await open(mode)
  if (mode === 'New') fill()
  if (mode === 'Edit') set('Range', 'South')
  const pending = Promise.withResolvers()
  fetch.mockReturnValueOnce(pending.promise)
  const send = mode === 'Delete' ? () => click('Delete Field Log') : submit
  act(() => { send(); send() })
  const modal = screen.getByRole(mode === 'Delete' ? 'alertdialog' : 'dialog')
  fireEvent.keyDown(modal, { key: 'Escape' })
  expect(modal.isConnected).toBe(true)
  pending.resolve(failure('AMBIGUOUS_WRITE_RESULT', 500))
  await screen.findByText(/operation may have succeeded/)
  fireEvent.keyDown(modal, { key: 'Escape' })
  expect(modal.isConnected).toBe(false)
  expect(screen.getByText(/Refresh the field log list/)).toBeTruthy()
  expect(writes()).toHaveLength(1)
})

it.each([[1, /Permission denied/], [2, /Location unavailable/], [3, /timed out/], [0, /cannot capture/]])(
  'preserves coordinates after location failure %s', async (code, message) => {
    vi.stubGlobal('isSecureContext', true)
    const getCurrentPosition = vi.fn((ok, fail) => fail({ code }))
    vi.stubGlobal('navigator', { geolocation: code ? { getCurrentPosition } : undefined })
    await open('Edit')
    expect(getCurrentPosition).not.toHaveBeenCalled()
    click('Use Current Location')
    expect(screen.getByText(message)).toBeTruthy()
    expect(field('Latitude').value).toBe('0')
    expect(field('Longitude').value).toBe('-12.3')
  })

it('captures a location only on request and never submits automatically', async () => {
  vi.stubGlobal('isSecureContext', true)
  const getCurrentPosition = vi.fn(ok => ok({ coords: { latitude: -14.5, longitude: 0 } }))
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } })
  await open('New')
  expect(getCurrentPosition).not.toHaveBeenCalled()
  click('Use Current Location')
  expect(field('Latitude').value).toBe('-14.5')
  expect(field('Longitude').value).toBe('0')
  expect(writes()).toHaveLength(0)
})
