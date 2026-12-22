import { Eye, Pencil, Trash2 } from 'lucide-react'
import DataTable from '../ui/DataTable'
import UserTypeBadge from './UserTypeBadge'

const actions = [
  { label: 'View', mode: 'view', icon: Eye },
  { label: 'Edit', mode: 'edit', icon: Pencil },
  { label: 'Delete', mode: 'delete', icon: Trash2 },
]

export default function UserTable({ items, onOpen }) {
  const columns = [
    {
      key: 'email', label: 'Email Address',
      render: user => (
        <div className="user-email">
          <span aria-hidden="true">{user.email.charAt(0).toUpperCase()}</span>
          {user.email}
        </div>
      ),
    },
    { key: 'mobile', label: 'Mobile Number', render: user => <span className="tabular-nums text-muted">{user.mobile}</span> },
    { key: 'type', label: 'User Type', render: user => <><UserTypeBadge type={user.type} />
      <span className="ml-2 text-xs">{user.isActive ? 'Active' : 'Inactive'}</span></> },
    {
      key: 'actions', label: 'Actions',
      render: user => (
        <div className="user-actions">
          {actions.map(({ label, mode, icon: Icon }) => (
            <button key={mode} type="button" title={label} aria-label={label + ' ' + user.email}
              className={'user-' + mode} onClick={() => onOpen(mode, user)}>
              <Icon size={17} aria-hidden="true" /><span>{label}</span>
            </button>
          ))}
        </div>
      ),
    },
  ]

  return (
    <div className="user-table">
      <DataTable caption="Users" columns={columns} rows={items} rowKey="userId" />
    </div>
  )
}
