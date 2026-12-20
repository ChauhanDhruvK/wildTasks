import { useState } from 'react'
import { Copy, ExternalLink, Pencil } from 'lucide-react'
import Button from '../ui/Button'
import { labels, sections, validPhoto } from './logFields'

export default function LogDetails({ log, onClose, onEdit }) {
  const [message, setMessage] = useState('')
  const pair = log.lat === '' ? '' : [log.lat, log.long].join(', ')
  const photo = log.photo.trim()

  async function copy() {
    try {
      await navigator.clipboard.writeText(pair)
      setMessage('Coordinates copied.')
    } catch {
      setMessage('Copy unavailable. Select the coordinates and copy manually.')
    }
  }

  return (
    <>
      <p className="mb-4 text-sm text-muted">Record ID <span className="font-mono select-all">{log.id}</span></p>
      {sections.slice(0, 3).map(([title, keys]) => (
        <section key={title} className="log-section">
          <h3>{title}</h3>
          <dl className="log-grid">
            {keys.map(key => <div key={key} className={key === 'desc' ? 'col-span-full' : ''}>
              <dt>{labels[key]}</dt><dd className="whitespace-pre-wrap">{log[key] || '—'}</dd>
            </div>)}
          </dl>
        </section>
      ))}
      <section className="log-section">
        <h3>Location and Evidence</h3>
        <p className="text-sm text-muted">Coordinates (latitude, longitude)</p>
        {pair ? <>
          <div className="flex flex-wrap items-center gap-x-4">
            <span className="select-all">{pair}</span>
            <Button variant="ghost" onClick={copy}><Copy size={15} />Copy Coordinates</Button>
          </div>
          <p role="status" className="text-sm">{message}</p>
        </> : <p>Location not recorded</p>}
        <p className="mt-3 text-sm text-muted">Photo URL</p>
        {validPhoto(photo) ? <>
          <p>{photo}</p>
          <a href={photo} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
            className="mt-2 inline-flex items-center gap-2 font-semibold text-primary underline">
            Open Photo Link <ExternalLink size={15} aria-hidden="true" />
          </a>
        </> : <p>—</p>}
      </section>
      <div className="log-buttons">
        <Button variant="secondary" onClick={onClose}>Close</Button>
        <Button onClick={onEdit}><Pencil size={16} />Edit</Button>
      </div>
    </>
  )
}
