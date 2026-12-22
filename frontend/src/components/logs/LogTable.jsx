import { useAdmin } from '../../context/AuthContext'
import { Eye, Image, MapPin, Pencil, Trash2 } from 'lucide-react'
import DataTable from '../ui/DataTable'
import { logLabel } from './logFields'

const actions = [
  ['View', Eye], ['Edit', Pencil], ['Delete', Trash2],
]

function pair(primary, secondary) {
  return <div>{primary}<span className="mt-1 block text-xs text-muted">{secondary || '—'}</span></div>
}

function indicator(Icon, present) {
  return present
    ? <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-900"><Icon size={14} aria-hidden="true" />Yes</span>
    : <span className="text-muted">No</span>
}

export default function LogTable({ items, onOpen }) {
  const admin = useAdmin()
  const fields = [
    ['logType', 'Log Type / Subtype', log => pair(<strong>{log.logType}</strong>, log.logSubType)],
    ['div', 'Division / Range', log => pair(log.div, log.range)],
    ['round', 'Round / Beat', log => pair(log.round, log.beat)],
    ['village', 'Village', log => log.village || '—'],
    ['surveyno', 'Survey Number', log => log.surveyno || '—'],
    ['lat', 'Location', log => indicator(MapPin, log.lat !== '')],
    ['photo', 'Photo', log => indicator(Image, Boolean(log.photo.trim()))],
    ['actions', 'Actions', log => (
      <div className="log-actions">
        {actions.filter(action => admin || action[0] !== 'Delete').map(([label, Icon]) => (
          <button key={label} type="button" title={label} aria-label={label + ' ' + logLabel(log)}
            onClick={() => onOpen(label.toLowerCase(), log)}><Icon size={16} aria-hidden="true" /><span>{label}</span></button>
        ))}
      </div>
    )],
  ]
  const columns = fields.map(([key, label, render]) => ({
    key, label, render: log => <>
      {key !== 'actions' && <span className="log-caption" aria-hidden="true">{label}</span>}
      {render(log)}
    </>,
  }))
  return <div className="log-table"><DataTable caption="Field Logs" columns={columns} rows={items} /></div>
}
