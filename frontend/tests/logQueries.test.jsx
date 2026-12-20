import { act, screen, waitFor, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { getAllLogs, getLogById, deleteLog } from '../src/services/logService'
import { textFilters, labels } from '../src/components/logs/logFields'
import { setup, log, set, field, click, query, page, success, failure } from './logFixture'

it('lists real fields, differentiates zero from absent, and never embeds photos', async () => {
  setup([log, { ...log, id: log.id.replace(/2$/, '3'), lat: '', long: '', photo: '' }])
  const table = within(await screen.findByRole('table'))
  expect(query()).toEqual({ page: '1', limit: '10', sortBy: 'logType', sortOrder: 'asc' })
  expect(fetch.mock.calls[0][1].cache).toBe('no-store')
  for (const text of [log.surveyno, log.logSubType, log.div, 'Yes', 'No']) expect(table.getAllByText(text)).toHaveLength(2)
  expect(document.querySelector('img')).toBeNull()
})

it('distinguishes empty search results, combines every filter and clears them', async () => {
  setup([])
  await screen.findByText('No field logs yet')
  click('More filters')
  const expected = {}
  for (const key of textFilters) {
    set('Filter by ' + labels[key], ' ' + log[key] + ' ')
    expected[key] = log[key]
  }
  set('Filter by location availability', 'false')
  set('Filter by photo availability', 'false')
  click('Apply filters')
  await screen.findByText('No matching field logs')
  expect(query()).toMatchObject({ ...expected, hasLocation: 'false', hasPhoto: 'false' })
  set('Filter by location availability', 'true')
  set('Filter by photo availability', 'true')
  click('Apply filters')
  await waitFor(() => expect(query()).toMatchObject({ hasLocation: 'true', hasPhoto: 'true' }))
  click('Clear filters')
  await screen.findByText('No field logs yet')
  expect(field('Filter by Survey Number').value).toBe('')
  expect(query()).not.toHaveProperty('hasPhoto')
})

it('debounces, aborts superseded searches and ignores late reads', async () => {
  setup()
  await screen.findByText(log.logType)
  vi.useFakeTimers()
  const pending = Promise.withResolvers()
  fetch.mockReturnValueOnce(pending.promise)
  set('Search field logs', '0012')
  await act(async () => vi.advanceTimersByTimeAsync(299))
  expect(fetch).toHaveBeenCalledTimes(1)
  await act(async () => vi.advanceTimersByTimeAsync(1))
  expect(query().search).toBe('0012')
  const signal = fetch.mock.calls.at(-1)[1].signal
  set('Search field logs', 'Forest')
  expect(signal.aborted).toBe(true)
  await act(async () => vi.advanceTimersByTimeAsync(300))
  await act(async () => pending.resolve(page([])))
  expect(screen.getByText(log.logType)).toBeTruthy()
  expect(query().search).toBe('Forest')
  click('Clear search')
  await act(async () => vi.advanceTimersByTimeAsync(1))
  expect(query()).not.toHaveProperty('search')
})

it('uses supported sorts, resets pages and requests server page sizes', async () => {
  fetch.mockResolvedValueOnce(page([log], 1, 11))
  setup()
  await screen.findByText('Page 1 of 2')
  expect([...field('Sort by').options].map(o => o.value)).toEqual([...textFilters, 'lat', 'long'])
  fetch.mockResolvedValueOnce(page([log], 2, 11))
  click('Next')
  await screen.findByText('Page 2 of 2')
  expect(query().page).toBe('2')
  set('Sort by', 'lat')
  await waitFor(() => expect(query()).toMatchObject({ page: '1', sortBy: 'lat' }))
  click('Sort descending')
  await waitFor(() => expect(query().sortOrder).toBe('desc'))
  set('Rows per page', '50')
  await waitFor(() => expect(query().limit).toBe('50'))
})

it('recovers from an offline initial load and retains same-query records after a failed refresh', async () => {
  fetch.mockRejectedValueOnce(new Error('private diagnostic'))
  setup()
  await screen.findByText('Unable to load field logs')
  click('Try again')
  await screen.findByText(log.logType)
  fetch.mockResolvedValueOnce(failure('DATABASE_UNAVAILABLE'))
  click('Refresh field logs')
  await screen.findByText(/Showing the previous results/)
  expect(screen.getByText(log.logType)).toBeTruthy()
  expect(screen.queryByText(/private diagnostic/)).toBeNull()
  click('Try again')
  await waitFor(() => expect(screen.queryByText(/Showing the previous results/)).toBeNull())
})

it('rejects invalid responses and unsafe or mismatched records', async () => {
  for (const data of [success({}), page([{ ...log, lat: '' }]), page([{ ...log, surveyno: 12 }]),
    page([{ ...log, photo: 'javascript:alert(1)' }]), page([{ ...log, long: 200 }])]) {
    fetch.mockResolvedValueOnce(data)
    await expect(getAllLogs()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  }
  fetch.mockResolvedValueOnce(success(log))
  await expect(getLogById('other')).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  fetch.mockResolvedValueOnce(success({ id: 'other', deleted: true }))
  await expect(deleteLog(log.id)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
})
