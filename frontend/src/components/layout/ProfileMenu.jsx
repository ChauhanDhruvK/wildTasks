import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import StatusBadge from '../ui/StatusBadge'

export default function ProfileMenu() {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const button = useRef(null)
  const location = useLocation()
  useEffect(() => { setOpen(false) }, [location])
  return <div className="relative" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
    onKeyDown={e => { if (e.key === 'Escape') { setOpen(false); button.current.focus() } }}>
    <button type="button" ref={button} className="avatar font-bold uppercase" aria-label="Account menu"
      aria-expanded={open} onClick={() => setOpen(!open)}>{user.email.slice(0, 2)}</button>
    {open && <div className="absolute right-0 top-full z-50 mt-2 grid w-60 gap-3 rounded-xl border border-line bg-white p-4 text-sm shadow-lg">
      <strong className="wrap-anywhere">{user.email}</strong>
      <div><StatusBadge value={user.type} /></div>
      <Link to="/profile" className="py-2 font-semibold text-primary">My Profile</Link>
      <button className="border-t border-line pt-3 text-left font-semibold" onClick={logout}>Logout</button>
    </div>}
  </div>
}
