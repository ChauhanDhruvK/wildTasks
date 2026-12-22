import { createElement } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import BaseProjectsPage from '../src/pages/ProjectsPage'
import asAdmin from './asAdmin'
const ProjectsPage = asAdmin(BaseProjectsPage)

export const project = {
  projectId: '00000000-0000-4000-8000-000000000001',
  projectName: 'Willow survey', status: 'In progress', startDate: '2028-02-29', endDate: '2028-03-10',
}

export function page(items = [project], { page = 1, limit = 10, totalItems = items.length } = {}) {
  return { items, pagination: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) } }
}

export function success(data, status = 200) {
  return Response.json({ success: true, message: 'OK', data }, { status })
}

export function failure(code, status, errors) {
  return Response.json({ success: false, code, message: 'Private diagnostic', errors }, { status })
}

export const button = name => screen.getByRole('button', { name })
export const field = name => screen.getByLabelText(name)
export const request = (index = -1) => {
  const [url, options] = fetch.mock.calls.at(index)
  return {
    path: url.pathname, query: Object.fromEntries(url.searchParams), method: options.method,
    body: options.body && JSON.parse(options.body), signal: options.signal,
  }
}

export async function start(data = page()) {
  const user = userEvent.setup()
  fetch.mockResolvedValueOnce(success(data))
  render(createElement(ProjectsPage))
  await screen.findByText(data.items[0]?.projectName ?? 'No projects yet')
  return user
}
