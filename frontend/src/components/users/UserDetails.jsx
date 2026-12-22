import { Pencil } from 'lucide-react'
import Button from '../ui/Button'
import UserTypeBadge from './UserTypeBadge'

export default function UserDetails({ user, onClose, onEdit }) {
  return (
    <>
      <dl className="grid gap-5 wrap-anywhere text-sm">
        <div>
          <dt className="text-muted">Email Address</dt>
          <dd className="mt-1 text-base font-semibold">{user.email}</dd>
        </div>
        <div>
          <dt className="text-muted">User ID</dt>
          <dd className="mt-1 select-all font-mono text-[13px]">{user.userId}</dd>
        </div>
        <div>
          <dt className="text-muted">Mobile Number</dt>
          <dd className="mt-1 font-medium tabular-nums">{user.mobile}</dd>
        </div>
        <div>
          <dt className="mb-1 text-muted">User Type</dt>
          <dd><UserTypeBadge type={user.type} /></dd>
        </div>
        <div><dt>Account</dt><dd>{user.isActive ? 'Active' : 'Inactive'}</dd></div>
        <div><dt>Last login</dt><dd>{user.lastLoginAt || 'No recorded sign-in'}</dd></div>
      </dl>
      <div className="user-dialog-actions">
        <Button variant="secondary" onClick={onClose}>Close</Button>
        <Button onClick={onEdit}><Pencil size={16} aria-hidden="true" />Edit</Button>
      </div>
    </>
  )
}
