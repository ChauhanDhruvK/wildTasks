import { useAdmin } from '../../context/AuthContext'
import { Link, NavLink } from 'react-router-dom'
import { X } from 'lucide-react'
import { navigation } from '../../config/navigation'

export default function Sidebar({ collapsed = false, onClose }) {
  const admin = useAdmin()
  return (
    <div className={`sidebar ${collapsed ? 'compact' : ''}`}>
      <div className="brand-row">
        <Link to="/dashboard" className="brand" onClick={onClose} aria-label="wildTasks dashboard">
          <img src="/pine.svg" width="38" height="40" alt="" />
          {!collapsed && <span>wild<span>Tasks</span></span>}
        </Link>
        {onClose && (
          <button type="button" className="drawer-close" onClick={onClose} aria-label="Close navigation">
            <X size={22} aria-hidden="true" />
          </button>
        )}
      </div>
      <nav aria-label="Main navigation">
        {!collapsed && <p className="nav-caption">Main menu</p>}
        {navigation.filter(item => admin || !['/users', '/settings'].includes(item.path)).map(({ path, label, icon: Icon }) => (
          <NavLink end key={path} to={path} title={collapsed ? label : undefined} aria-label={label} onClick={onClose}
            className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}>
            <Icon size={21} aria-hidden="true" />
            {collapsed ? <span className="nav-tooltip" aria-hidden="true">{label}</span> : label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
