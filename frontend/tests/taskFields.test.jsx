import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { taskInput, progressChange, validPercent, newTask } from '../src/components/tasks/taskFields'
import TaskProgress from '../src/components/tasks/TaskProgress'
import { project, task, ada, ben, id } from './taskFixture'

const validate = (patch, original) => taskInput({ ...task, ...patch }, original, new Map([[project.projectId, project]]),
  new Map([[ada.userId, ada], [ben.userId, ben]]))
const change = (status, progress, key, value) =>
  progressChange({ taskStatus: status, taskCompletedPercentage: progress }, key, value)

it('trims free text, defaults optional values and sends no primary key or unknown fields', () => {
  const { changes, errors } = validate({ ...newTask, projectId: project.projectId,
    taskName: '  Survey  ', taskType: '  Count  ', startDate: project.startDate, endDate: project.endDate,
    taskFreq: '  Daily ', extra: 'ignore' })
  expect(errors).toEqual({})
  expect(changes).toEqual({ ...newTask, projectId: project.projectId, taskName: 'Survey', taskType: 'Count',
    taskFreq: 'Daily', startDate: project.startDate, endDate: project.endDate })
})

it('checks trimmed field limits, calendars, required choices and real references', () => {
  expect(validate({ taskName: 'x'.repeat(150), desc: 'x'.repeat(2000), taskType: 'x'.repeat(100) }).errors).toEqual({})
  const errors = validate({ taskName: 'x'.repeat(151), desc: 'x'.repeat(2001), taskType: 'x'.repeat(101),
    startDate: '2028-02-30', endDate: '29/02/2028', projectId: id(99), taskFreq: 'Often', taskStatus: 'Done',
    userIds: [id(98)] }).errors
  expect(Object.keys(errors).sort()).toEqual(['taskName', 'desc', 'taskType', 'startDate', 'endDate', 'projectId',
    'taskFreq', 'taskStatus', 'userIds'].sort())
})

it('accepts inclusive and same-day dates but rejects reversed and outside ranges', () => {
  expect(validate({ startDate: project.startDate, endDate: project.endDate }).errors).toEqual({})
  expect(validate({ startDate: project.endDate, endDate: project.endDate }).errors).toEqual({})
  expect(validate({ startDate: project.endDate }).errors.endDate).toBeTruthy()
  expect(Object.keys(validate({ startDate: '2028-01-31', endDate: '2028-03-01' }).errors)).toEqual(['startDate', 'endDate'])
})

it('handles assignment equality as a set and explicit clearing as an empty array', () => {
  expect(validate({ userIds: [ben.userId, ada.userId] }, task).changes).toEqual({})
  expect(validate({ userIds: [] }, task).changes).toEqual({ userIds: [] })
  expect(validate({ userIds: [ben.userId, ben.userId] }).errors.userIds).toMatch(/once/)
  expect(validate({ userIds: Array.from({ length: 101 }, (_, i) => id(i)) }).errors.userIds).toMatch(/100/)
  const records = new Map(Array.from({ length: 100 }, (_, i) => [id(i), {}]))
  expect(taskInput({ ...task, userIds: [...records.keys()] }, task, new Map([[project.projectId, project]]), records).errors).toEqual({})
})

it.each([
  ['Yet to start', 0, '1', 'In progress'],
  ['In progress', 30, '0', 'In progress'],
  ['In progress', 99, '100', 'Completed'],
  ['Hold', 0, '99', 'Hold'],
  ['Hold', 50, '0', 'Hold'],
  ['Hold', 75, '100', 'Completed'],
  ['Completed', 100, '0', 'Yet to start'],
  ['Completed', 100, '55', 'In progress'],
])('derives the Phase 6 transition from %s at %i to %s percent', (before, initial, next, expected) => {
  const derived = change(before, initial, 'taskCompletedPercentage', next)
  expect(derived.taskStatus).toBe(expected)
  expect(validate(derived).errors).toEqual({})
  expect(validate(derived).changes.taskCompletedPercentage).toBe(Number(next))
})

it('sets the endpoints and requires explicit progress for both ways of reopening', () => {
  expect(change('Hold', 25, 'taskStatus', 'Completed').taskCompletedPercentage).toBe(100)
  expect(change('Completed', 100, 'taskStatus', 'Yet to start').taskCompletedPercentage).toBe(0)
  for (const status of ['Hold', 'In progress']) {
    const patch = change('Completed', 100, 'taskStatus', status)
    expect(patch.taskCompletedPercentage).toBe('')
    expect(validate(patch).errors.taskCompletedPercentage).toBeTruthy()
  }
})

it('rejects blank, fractional and out-of-range progress and inconsistent explicit pairs', () => {
  for (const value of ['', ' ', -1, 1.5, 101, NaN, Infinity, '1e2']) expect(validPercent(value)).toBe(false)
  for (const [taskStatus, taskCompletedPercentage] of [['Completed', 99], ['Yet to start', 1], ['In progress', 100], ['Hold', 100]]) {
    expect(validate({ taskStatus, taskCompletedPercentage }).errors.taskCompletedPercentage).toBeTruthy()
  }
})

it('shows a labelled progress element and exact text, never clamping malformed values', () => {
  const { rerender } = render(<TaskProgress value={0} />)
  for (const value of [0, 99, 100]) {
    rerender(<TaskProgress value={value} />)
    expect(screen.getByRole('progressbar', { name: 'Completion' }).value).toBe(value)
    expect(screen.getByText(value + '%')).toBeTruthy()
  }
  for (const value of [-1, 101, '70', null, 2.5]) {
    rerender(<TaskProgress value={value} />)
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(screen.getByText('Progress unavailable')).toBeTruthy()
  }
})

it('does not rewrite untouched text from an existing task when its frequency changes', () => {
  const stored = { ...task, taskName: '  Bird census', desc: 'Note  ', taskType: ' Survey ' }
  expect(validate({ ...stored, taskFreq: 'Daily' }, stored).changes).toEqual({ taskFreq: 'Daily' })
})

it('rejects malformed UUID versions and variants even if a lookup contains them', () => {
  const projectId = project.projectId.replace('-4000-', '-9000-')
  const userId = ada.userId.replace('-8000-', '-7000-')
  const { errors } = taskInput({ ...task, projectId, userIds: [userId] }, null,
    new Map([[projectId, project]]), new Map([[userId, ada]]))
  expect(Object.keys(errors)).toEqual(['projectId', 'userIds'])
})
