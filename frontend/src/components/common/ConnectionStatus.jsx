import { useState } from 'react'
import { Activity, Database, RefreshCw, Server } from 'lucide-react'
import Button from '../ui/Button'
import Card from '../ui/Card'
import LoadingSpinner from '../ui/LoadingSpinner'
import Modal from '../ui/Modal'

const connection = {
  checking: { label: 'Checking', summary: 'Checking connection', api: 'Checking', db: 'Checking' },
  connected: { label: 'Connected', summary: 'Backend and database connected', api: 'Connected', db: 'Connected' },
  degraded: { label: 'Database unavailable', summary: 'Backend connected but database unavailable', api: 'Connected', db: 'Unavailable' },
  offline: { label: 'Backend offline', summary: 'Backend unavailable', api: 'Unavailable', db: 'Not checked' },
}

function Service({ name, description, value, icon: Icon }) {
  return (
    <div className="service">
      <span className="service-icon"><Icon size={21} aria-hidden="true" /></span>
      <div>
        <h3>{name}</h3>
        <p>{description}</p>
      </div>
      <span className="service-value" data-value={value}>
        <span className="dot" />{value}
      </span>
    </div>
  )
}

function Details({ health, inDialog = false }) {
  const { state, checkedAt, reason, refresh } = health
  const { api, db, summary } = connection[state]
  const checking = state === 'checking'
  return (
    <>
      <div className="status-heading">
        {!inDialog && <h2><Activity size={21} aria-hidden="true" />System status</h2>}
        <p className="last-check">
          {checkedAt ? 'Last checked ' + checkedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'Checking connection…'}
        </p>
        <Button variant="secondary" disabled={checking} onClick={refresh} className="refresh-button">
          {checking ? <LoadingSpinner size={16} /> : <RefreshCw size={16} aria-hidden="true" />}
          Refresh
        </Button>
      </div>
      <p role="status" className="sr-only">{summary}</p>
      <div className="services">
        <Service icon={Server} name="Backend API" description="Application server" value={api} />
        <Service icon={Database} name="Database" description="Google Sheets" value={db} />
      </div>
      {inDialog && (
        <p className="mt-4 text-sm text-muted">
          {reason === 'INVALID_API_URL' ? 'Check the API address and restart the frontend.'
            : reason === 'TIMEOUT' ? 'The check timed out. Refresh to try again.'
            : reason === 'INVALID_RESPONSE' ? 'Unexpected response. Check the API address and refresh.'
            : state === 'offline' ? 'Check that the local backend is running, then refresh.'
            : state === 'degraded' ? 'The server is reachable. Check database access and sheet headers, then refresh.'
            : summary}
        </p>
      )}
    </>
  )
}

export default function ConnectionStatus({ health, compact = false }) {
  const [open, setOpen] = useState(false)
  const { label, summary } = connection[health.state]
  if (!compact) {
    return <Card as="section" aria-label="System status" className="status-card"><Details health={health} /></Card>
  }
  return (
    <>
      <button className="connection-trigger" data-state={health.state} type="button"
        onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={summary + '. View connection details'}>
        <span className="dot" />
        <span>{label}</span>
      </button>
      <Modal title="Connection details" open={open} onClose={() => setOpen(false)}>
        <Details health={health} inDialog />
      </Modal>
    </>
  )
}
