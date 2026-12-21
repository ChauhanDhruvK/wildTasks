import apiClient, { ApiError } from './apiClient'
import { isUuid } from './responseChecks'
import { projectStatuses, taskStatuses, taskFrequencies } from '../config/statusConfig'
import { calendarDate } from '../components/projects/projectFields'

const count = n => Number.isSafeInteger(n) && n >= 0
const counts = (object, keys) => keys.every(key => count(object?.[key]))
const rows = (items, test) => Array.isArray(items) && items.every(row => row && test(row))
const rate = (n, total) => total === 0 ? n === null : Number.isFinite(n) && n >= 0 && n <= 100
const text = value => typeof value === 'string'

function distribution(items, total, options) {
  return rows(items, row => text(row.label) && count(row.count))
    && items.reduce((sum, row) => sum + row.count, 0) === total
    && (!options || (items.length === options.length && options.every(label => items.some(r => r.label === label))))
}

function valid(data) {
  const { summary: s, projects: p, tasks: t, users: u, fieldLogs: l, generatedAt, asOfDate } = data ?? {}
  if (!calendarDate(asOfDate) || !text(generatedAt) || !Number.isFinite(Date.parse(generatedAt))
    || new Date(generatedAt).toISOString() !== generatedAt || !generatedAt.startsWith(asOfDate)
    || !counts(s, ['totalProjects', 'totalUsers', 'totalTasks', 'totalLogs'])) return false
  const totals = row => counts(row, ['total', 'pending', 'completed']) && row.pending + row.completed === row.total
  const preview = row => text(row.taskName) && (row.projectName === null || text(row.projectName))
    && calendarDate(row.endDate) && taskStatuses.includes(row.taskStatus) && count(row.days) && rate(row.progress, 1)
  return counts(p, ['active', 'completed', 'withTasks', 'withoutTasks']) && rate(p.completionRate, s.totalProjects)
    && distribution(p.statuses, s.totalProjects, projectStatuses)
    && rows(p.progress, row => isUuid(row.projectId) && text(row.projectName) && projectStatuses.includes(row.status)
      && calendarDate(row.startDate) && calendarDate(row.endDate) && totals(row) && rate(row.averageCompletion, row.total))
    && p.progress.length === s.totalProjects && totals(t) && t.total <= s.totalTasks
    && counts(t, ['assigned', 'unassigned']) && rate(t.averageCompletion, t.total) && rate(t.completionRate, t.total)
    && distribution(t.statuses, t.total, taskStatuses) && distribution(t.frequencies, t.total, taskFrequencies)
    && distribution(t.types, t.total) && counts(t.deadlines, ['today', 'upcoming', 'overdue', 'later'])
    && rows(t.overdue, preview) && rows(t.upcoming, preview)
    && counts(u, ['admins', 'regular', 'withTasks', 'withoutTasks'])
    && rows(u.workload, row => isUuid(row.userId) && text(row.email) && ['admin', 'user'].includes(row.type)
      && totals(row) && count(row.overdue)) && u.workload.length === s.totalUsers
    && counts(l, ['withLocation', 'withoutLocation', 'withPhoto', 'withoutPhoto'])
    && ['divisions', 'ranges', 'types', 'subtypes'].every(key => distribution(l[key], s.totalLogs))
}

export async function getDashboardSummary(query, options) {
  const { data } = await apiClient.get('dashboard/summary', { ...options, query })
  if (!valid(data)) throw new ApiError('INVALID_RESPONSE', 'The dashboard response was incomplete or invalid.')
  return data
}
