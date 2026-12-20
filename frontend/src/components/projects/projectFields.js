import { projectStatuses } from '../../config/statusConfig'

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
})

export function calendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value ? date : null
}

export function displayDate(value) {
  const date = calendarDate(value)
  return date ? dateFormat.format(date) : '—'
}

export function projectInput(values, original) {
  const { status, startDate, endDate } = values
  const projectName = values.projectName.trim()
  const errors = {}
  if (!projectName) errors.projectName = 'Enter a project name.'
  else if (projectName.length > 150) errors.projectName = 'Use at most 150 characters.'
  if (!projectStatuses.includes(status)) errors.status = 'Choose a valid status.'
  if (!calendarDate(startDate)) errors.startDate = 'Enter a valid start date.'
  if (!calendarDate(endDate)) errors.endDate = 'Enter a valid end date.'
  if (!errors.startDate && !errors.endDate && endDate < startDate) {
    errors.endDate = 'End date must be on or after the start date.'
  }

  const changes = {}
  for (const [key, value] of Object.entries({ projectName, status, startDate, endDate })) {
    if (value !== original?.[key]) changes[key] = value
  }
  return { changes, errors }
}
