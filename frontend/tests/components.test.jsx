import { useState } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import ErrorBoundary from '../src/components/common/ErrorBoundary'
import Button from '../src/components/ui/Button'
import Input from '../src/components/ui/Input'
import Textarea from '../src/components/ui/Textarea'
import Select from '../src/components/ui/Select'
import Modal from '../src/components/ui/Modal'
import ConfirmDialog from '../src/components/ui/ConfirmDialog'
import StatusBadge from '../src/components/ui/StatusBadge'
import DataTable from '../src/components/ui/DataTable'
import Pagination from '../src/components/ui/Pagination'

it('disables a busy button, communicates pending state and supports keyboard activation when ready', async () => {
  const user = userEvent.setup()
  const click = vi.fn()
  const { rerender } = render(<Button onClick={click} loading>Save</Button>)
  const button = screen.getByRole('button', { name: 'Save' })
  expect(button.disabled).toBe(true)
  expect(button.getAttribute('aria-busy')).toBe('true')
  await user.click(button)
  expect(click).not.toHaveBeenCalled()
  rerender(<Button onClick={click}>Save</Button>)
  await user.tab()
  await user.keyboard('{Enter}')
  expect(click).toHaveBeenCalledTimes(1)
})

it('links labels, hints and validation feedback to their controls', async () => {
  const user = userEvent.setup()
  render(<>
    <Input label="Name" hint="Enter a name" error="Required" />
    <Textarea label="Description" hint="Two lines" />
    <Select label="Choice" disabled><option>First</option></Select>
  </>)
  const name = screen.getByRole('textbox', { name: 'Name', description: 'Required' })
  expect(name.getAttribute('aria-invalid')).toBe('true')
  const description = screen.getByRole('textbox', { name: 'Description', description: 'Two lines' })
  await user.type(description, 'Line')
  expect(description.value).toBe('Line')
  expect(screen.getByLabelText('Choice').disabled).toBe(true)
})

it.each([
  ['Yet to start', 'slate'], ['In progress', 'blue'], ['Hold', 'amber'], ['Completed', '#12653f'],
  ['user', 'slate'], ['admin', 'blue'], ['Daily', '#12653f'], ['Weekly', 'blue'], ['Monthly', 'amber'],
  ['Yearly', 'slate'], ['Other', 'slate'], ['__proto__', 'slate'], [undefined, 'slate'],
])('displays the exact status %s with its tone or neutral fallback', (value, tone) => {
  render(<StatusBadge value={value} />)
  expect(screen.getByText(value ?? 'Unknown').className).toContain(tone)
})

it('renders accessible loading, empty and populated table states with custom cells', () => {
  const props = { caption: 'Sample', columns: [{ key: 'number', label: 'Number', render: row => '#' + row.number }] }
  const { rerender } = render(<DataTable {...props} loading />)
  expect(screen.getByRole('status').textContent).toContain('Loading')
  rerender(<DataTable {...props} rows={[]} />)
  expect(screen.getByText('No results')).toBeTruthy()
  rerender(<DataTable {...props} rows={[{ id: 'a', number: 0 }]} />)
  const table = within(screen.getByRole('table', { name: 'Sample' }))
  expect(table.getByRole('columnheader').getAttribute('scope')).toBe('col')
  expect(table.getByRole('cell').textContent).toBe('#0')
})

it('uses one-based pagination, respects bounds and hides empty pagination', async () => {
  const user = userEvent.setup()
  const change = vi.fn()
  const { rerender } = render(<Pagination page={1} totalPages={2} onPageChange={change} />)
  expect(screen.getByText('Previous').disabled).toBe(true)
  await user.click(screen.getByText('Next'))
  expect(change).toHaveBeenCalledWith(2)
  rerender(<Pagination page={2} totalPages={2} onPageChange={change} />)
  expect(screen.getByText('Next').disabled).toBe(true)
  await user.click(screen.getByText('Previous'))
  expect(change).toHaveBeenLastCalledWith(1)
  rerender(<Pagination page={1} totalPages={0} onPageChange={change} />)
  expect(screen.queryByRole('navigation')).toBeNull()
})

function ExampleDialog({ confirm }) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return <>
    <Button onClick={() => setOpen(true)}>Open</Button>
    {confirm
      ? <ConfirmDialog open={open} title="Confirm change" message="Continue?"
          onCancel={close} onConfirm={() => { confirm(); close() }} />
      : <Modal open={open} title="Information" onClose={close}>Details</Modal>}
  </>
}

it('names the modal, moves focus inside, closes on Escape and restores focus and scrolling', async () => {
  const user = userEvent.setup()
  render(<ExampleDialog />)
  const open = screen.getByText('Open')
  await user.click(open)
  const dialog = screen.getByRole('dialog', { name: 'Information' })
  expect(dialog.getAttribute('aria-modal')).toBe('true')
  expect(dialog.contains(document.activeElement)).toBe(true)
  expect(document.body.style.overflow).toBe('hidden')
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(open)
  expect(document.body.style.overflow).toBe('')
  await user.click(open)
  await user.click(screen.getByRole('button', { name: 'Close dialog' }))
  expect(document.activeElement).toBe(open)
})

it('focuses Cancel first, makes Escape safe and confirms only on explicit action', async () => {
  const user = userEvent.setup()
  const confirm = vi.fn()
  render(<ExampleDialog confirm={confirm} />)
  const open = screen.getByText('Open')
  await user.click(open)
  expect(screen.getByRole('alertdialog', { name: 'Confirm change', description: 'Continue?' })).toBeTruthy()
  expect(document.activeElement).toBe(screen.getByText('Cancel'))
  await user.keyboard('{Escape}')
  expect(confirm).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(open)
  await user.click(open)
  await user.click(screen.getByText('Confirm'))
  expect(confirm).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('alertdialog')).toBeNull()
})

it('hides rendering error details and successfully retries a recovered view', async () => {
  const user = userEvent.setup()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  let broken = true
  function View() {
    if (broken) throw new Error('Internal details')
    return <p>Recovered</p>
  }
  render(<ErrorBoundary><View /></ErrorBoundary>)
  expect(screen.getByRole('alert').textContent).not.toContain('Internal')
  broken = false
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(screen.getByText('Recovered')).toBeTruthy()
})
