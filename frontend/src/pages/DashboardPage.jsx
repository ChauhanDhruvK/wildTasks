import { useAdmin } from '../context/AuthContext'
import { Link, useOutletContext } from 'react-router-dom'
import { ArrowUpRight, CalendarDays, RefreshCw, SlidersHorizontal } from 'lucide-react'
import { modules } from '../config/navigation'
import { taskStatuses } from '../config/statusConfig'
import useDashboard from '../hooks/useDashboard'
import Card from '../components/ui/Card'
import Button from '../components/ui/Button'
import LoadingState from '../components/ui/LoadingState'
import ErrorState from '../components/ui/ErrorState'
import ConnectionStatus from '../components/common/ConnectionStatus'
import { displayDate } from '../components/projects/projectFields'
import { StatusChart, Progress, Bars, percent } from '../components/dashboard/Charts'
import { DeadlineList, ProjectTable, Workload } from '../components/dashboard/AnalyticsTables'
import '../components/dashboard/dashboard.css'

function Totals({ data }) {
  const { summary, projects, users, fieldLogs } = data
  const values = [
    [summary.totalProjects, projects.active + ' in progress'],
    [summary.totalUsers, users.withTasks + ' with tasks'],
    [summary.totalTasks, 'Across all projects'],
    [summary.totalLogs, fieldLogs.withLocation + ' with location'],
  ]
  return <section aria-label="Quick access" className="dash-kpis">
    {modules.map(({ path, label, icon: Icon, tone }, i) => (
      <Card as={Link} key={path} to={path} className="dash-kpi">
        <span className="module-icon" data-tone={tone}><Icon aria-hidden="true" size={21} /></span>
        <ArrowUpRight aria-hidden="true" size={18} className="text-muted" />
        <h2>Total {label}</h2><strong>{values[i][0]}</strong><p>{values[i][1]}</p>
      </Card>
    ))}
  </section>
}

function Filters({ dashboard }) {
  const { query, filter, clear, global } = dashboard
  const choices = [
    ['projectId', 'Project', 'All projects', global.projects.progress.map(p => [p.projectId, p.projectName])],
    ['taskStatus', 'Task status', 'All statuses', taskStatuses.map(s => [s, s])],
    ['userId', 'Assigned user', 'All users', global.users.workload.map(u => [u.userId, u.email])],
  ]
  return <Card as="section" aria-label="Task filters" className="dash-filters">
    <strong><SlidersHorizontal size={16} aria-hidden="true" />Task filters</strong>
    {choices.map(([key, label, all, options]) => (
      <select key={key} aria-label={label} value={query[key] ?? ''} onChange={e => filter(key, e.target.value)}>
        <option value="">{all}</option>
        {query[key] && !options.some(([id]) => id === query[key]) && <option value={query[key]}>Unavailable selection</option>}
        {options.map(([id, title]) => <option key={id} value={id}>{title}{key === 'projectId' && ' · ' + id.slice(-8)}</option>)}
      </select>
    ))}
    <button type="button" onClick={clear} disabled={!Object.values(query).some(Boolean)}>Clear filters</button>
  </Card>
}

function Analytics({ data }) {
  const { projects, tasks, users, fieldLogs: logs, summary } = data
  const { deadlines } = tasks
  return <>
    {Object.values(summary).every(n => !n) ? <p role="status">No records yet. Open a module above to add your first record.</p>
      : !tasks.total && <p role="status">{summary.totalTasks ? 'No tasks match these filters.' : 'No tasks yet.'}</p>}
    <div className="dash-pair">
      <StatusChart title="Project status" rows={projects.statuses} total={summary.totalProjects}>
        All projects · {percent(projects.completionRate)} completed · {projects.withTasks} with tasks · {projects.withoutTasks} without
      </StatusChart>
      <StatusChart title="Task status" rows={tasks.statuses} total={tasks.total}>
        Matching tasks · {tasks.pending} pending · {tasks.assigned} assigned · {tasks.unassigned} unassigned
      </StatusChart>
    </div>
    <Card className="dash-panel">
      <h2>Task progress</h2>
      <div className="dash-row mt-4"><span>Average completion</span><Progress value={tasks.averageCompletion} /></div>
      <div className="dash-row mt-3"><span>Task completion rate</span><strong>{percent(tasks.completionRate)}</strong></div>
    </Card>
    <ProjectTable projects={projects} />
    <Card className="dash-panel">
      <h2>Pending deadlines</h2>
      <dl className="dash-due">
        {Object.entries({ overdue: 'Overdue', today: 'Due today', upcoming: 'Next 7 days', later: 'Later' }).map(([key, title]) =>
          <div key={key}><dt>{title}</dt><dd>{deadlines[key]}</dd></div>)}
      </dl>
    </Card>
    <div className="dash-pair">
      <DeadlineList rows={tasks.overdue} overdue />
      <DeadlineList rows={tasks.upcoming} />
    </div>
    <Card className="dash-panel dash-pair">
      <Bars title="Task frequency" rows={tasks.frequencies} />
      <Bars title="Task type" rows={tasks.types} />
    </Card>
    <Workload users={users} />
    <Card as="section" aria-label="Field log analytics" className="dash-panel dash-logs">
      <div className="dash-row"><h2>Field log analytics</h2><Link to="/logs">All field logs →</Link></div>
      <p>All {summary.totalLogs} observations · Independent of task filters</p>
      <div className="dash-pair">
        <Bars title="Location coverage" rows={[{ label: 'With coordinates', count: logs.withLocation }, { label: 'Without coordinates', count: logs.withoutLocation }]} />
        <Bars title="Photo references" rows={[{ label: 'With photo', count: logs.withPhoto }, { label: 'Without photo', count: logs.withoutPhoto }]} />
        <Bars title="Division" rows={logs.divisions} /><Bars title="Range" rows={logs.ranges} />
        <Bars title="Log type" rows={logs.types} /><Bars title="Log subtype" rows={logs.subtypes} />
      </div>
    </Card>
  </>
}

function Personal({ data }) {
  const { summary, tasks, projects } = data
  const cards = [
    ['My Projects', summary.totalProjects, '/projects'],
    ['My Tasks', tasks.total, '/tasks'],
    ['My Completed Tasks', tasks.completed, '/tasks'],
    ['My Pending Tasks', tasks.pending, '/tasks'],
    ['My Overdue Tasks', tasks.deadlines.overdue, '/tasks'],
    ['My Upcoming Tasks', tasks.deadlines.upcoming, '/tasks'],
    ['My Field Logs', summary.totalLogs, '/logs'],
  ]
  return <>
    <section aria-label="My totals" className="dash-kpis">
      {cards.map(([title, count, path]) => <Card key={title} as={Link} to={path} className="dash-kpi">
        <ArrowUpRight size={18} aria-hidden="true" /><h2>{title}</h2><strong>{count}</strong>
      </Card>)}
      <Card className="dash-kpi"><h2>My task progress</h2><strong>{percent(tasks.averageCompletion)}</strong></Card>
    </section>
    <ProjectTable projects={projects} />
    <div className="dash-pair">
      <DeadlineList rows={tasks.overdue} overdue />
      <DeadlineList rows={tasks.upcoming} />
    </div>
  </>
}

function DashboardOverview() {
  const admin = useAdmin()
  const { health } = useOutletContext()
  const dashboard = useDashboard()
  const { global, data, loading, error, refresh } = dashboard
  return <div className="analytics">
    <div className="dash-row">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">{admin ? 'Dashboard overview' : 'My dashboard'}</h2>
        <p className="mt-1">{admin ? 'Global totals' : 'My assignments and observations'}{global && ' · Snapshot for ' + displayDate(global.asOfDate) + ' UTC'}</p>
      </div>
      <div className="dash-row">
        {global && <p role="status">Last updated {global.generatedAt.slice(11, 19)} UTC</p>}
        <Button onClick={refresh} disabled={loading} aria-label="Refresh dashboard"><RefreshCw size={16} />Refresh</Button>
      </div>
    </div>
    {global && admin && <><Totals data={global} /><Filters dashboard={dashboard} /></>}
    {loading && <LoadingState message={global ? 'Refreshing dashboard…' : 'Loading dashboard…'} />}
    {error && <Card><ErrorState title="Unable to load dashboard" message={error.message +
      (global ? ' Displayed figures may be stale. Last successful update shown above.' : '')} onRetry={refresh} /></Card>}
    {data && (admin ? <Analytics data={data} /> : <Personal data={data} />)}
    <ConnectionStatus health={health} />
  </div>
}

export default function DashboardPage() {
  const date = new Date().toLocaleDateString('en-US', { dateStyle: 'full' })

  return (
    <div className="dashboard">
      <section className="welcome">
        <div className="welcome-date"><CalendarDays size={17} aria-hidden="true" />{date}</div>
        <h1>Welcome to <span>wildTasks</span></h1>
        <p>Manage forest projects, coordinate your team, and track field observations in one place.</p>
      </section>
      <DashboardOverview />
    </div>
  )
}
