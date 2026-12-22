import { createElement } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import BaseFieldLogsPage from '../src/pages/FieldLogsPage'
import asAdmin from './asAdmin'
const FieldLogsPage = asAdmin(BaseFieldLogsPage)
import { labels } from '../src/components/logs/logFields'

export const log = {
  id: '10000000-0000-4000-8000-000000000002', div: 'Willow', range: 'East', round: 'One', beat: 'Pond',
  village: 'Birch', surveyno: '0012', logType: 'Forest Survey', logSubType: 'Trail',
  desc: 'Fictional observation', lat: 0, long: -12.3, photo: 'https://example.com/test.jpg',
}
export const success = (data, status = 200) => Response.json({ success: true, message: 'OK', data }, { status })
export const failure = (code, status = 503, errors) => Response.json({ success: false, code, message: 'private diagnostic', errors }, { status })
export const page = (items = [log], current = 1, total = items.length) => success({ items, pagination: {
  page: current, totalItems: total, totalPages: Math.ceil(total / 10), limit: 10,
} })
export const button = name => screen.getByRole('button', { name })
export function click(name) {
  const target = button(name)
  target.focus()
  fireEvent.click(target)
}
export const field = name => screen.getByLabelText(name)
export const set = (name, value) => fireEvent.change(field(name), { target: { value } })
export const query = () => Object.fromEntries(fetch.mock.calls.at(-1)[0].searchParams)
export const writes = () => fetch.mock.calls.map(([, options]) => options).filter(options => options.method !== 'GET')
export const body = () => JSON.parse(writes()[0].body)
export function setup(items) {
  fetch.mockImplementation(async (url, options) => {
    if (options.method !== 'GET') return failure('DATABASE_READ_ONLY', 403)
    return url.pathname === '/api/logs' ? page(items) : success(log)
  })
  render(createElement(FieldLogsPage))
}
export async function open(mode) {
  setup()
  await screen.findByText(log.logType)
  click(mode === 'New' ? 'New Field Log' : new RegExp('^' + mode + ' Forest Survey'))
  if (mode === 'Edit') await screen.findByLabelText('Division')
}
export function fill() {
  for (const [key, label] of Object.entries(labels)) set(label, String(log[key]))
}
