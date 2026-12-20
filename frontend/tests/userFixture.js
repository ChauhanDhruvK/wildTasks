import { createElement } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import UsersPage from '../src/pages/UsersPage'

export const member = {
  userId: '10000000-0000-4000-8000-000000000011',
  email: 'arden@example.com', mobile: '+0012345678', type: 'admin',
}
export const other = {
  userId: '10000000-0000-4000-8000-000000000012',
  email: 'birch@example.com', mobile: '+12025550126', type: 'user',
}

export function page(items = [member], { page = 1, limit = 10, totalItems = items.length } = {}) {
  return { items, pagination: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) } }
}

export const success = (data, status = 200) => Response.json({ success: true, message: 'OK', data }, { status })
export const failure = (code, status, errors) =>
  Response.json({ success: false, code, message: 'Private diagnostic', errors }, { status })

export const button = name => screen.getByRole('button', { name })
export const field = name => screen.getByLabelText(name)
export const set = (label, value) => fireEvent.change(field(label), { target: { value } })

export function request(index = -1) {
  const [url, options] = fetch.mock.calls.at(index)
  return {
    path: url.pathname, query: Object.fromEntries(url.searchParams), method: options.method,
    body: options.body && JSON.parse(options.body), signal: options.signal, cache: options.cache,
  }
}

export async function start(data = page()) {
  const user = userEvent.setup()
  fetch.mockResolvedValueOnce(success(data))
  render(createElement(UsersPage))
  await screen.findByText(data.items[0]?.email ?? 'No users yet')
  return user
}
