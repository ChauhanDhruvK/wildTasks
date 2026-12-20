import { Link, useOutletContext } from 'react-router-dom'
import { ArrowUpRight, CalendarDays } from 'lucide-react'
import { modules } from '../config/navigation'
import Card from '../components/ui/Card'
import ConnectionStatus from '../components/common/ConnectionStatus'

export default function DashboardPage() {
  const { health } = useOutletContext()
  const date = new Date().toLocaleDateString('en-US', { dateStyle: 'full' })

  return (
    <div className="dashboard">
      <section className="welcome">
        <div className="welcome-date"><CalendarDays size={17} aria-hidden="true" />{date}</div>
        <h1>Welcome to <span>wildTasks</span></h1>
        <p>Manage forest projects, coordinate your team, and track field observations in one place.</p>
      </section>
      <section aria-labelledby="quick-heading">
        <h2 id="quick-heading" className="section-title">Quick access</h2>
        <div className="quick-grid">
          {modules.map(({ path, label, summary, icon: Icon, tone }) => (
            <Card as={Link} to={path} key={path} className="quick-card">
              <span className="module-icon" data-tone={tone}><Icon aria-hidden="true" size={24} /></span>
              <ArrowUpRight size={19} className="quick-arrow" aria-hidden="true" />
              <h3>{label}</h3>
              <p>{summary}</p>
            </Card>
          ))}
        </div>
      </section>
      <ConnectionStatus health={health} />
    </div>
  )
}
