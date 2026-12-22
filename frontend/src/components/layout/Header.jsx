import { Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { environment } from '../../config/env'
import ProfileMenu from './ProfileMenu'
import Breadcrumbs from './Breadcrumbs'
import ConnectionStatus from '../common/ConnectionStatus'

export default function Header({ title, health, collapsed, onCollapse, drawerOpen, onOpen }) {
  const PanelIcon = collapsed ? PanelLeftOpen : PanelLeftClose
  return (
    <header className="app-header">
      <button type="button" aria-label="Open navigation" aria-expanded={drawerOpen} aria-haspopup="dialog"
        className="icon-button mobile-toggle" onClick={onOpen}>
        <Menu aria-hidden="true" size={23} />
      </button>
      <button type="button" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-expanded={!collapsed} aria-controls="desktop-sidebar" onClick={onCollapse}
        className="icon-button desktop-toggle">
        <PanelIcon aria-hidden="true" size={21} />
      </button>
      <span className="divider hidden sm:block" aria-hidden="true" />
      <Breadcrumbs title={title} />
      <div className="header-tools">
        <ConnectionStatus health={health} compact />
        <span className="environment">{environment}</span>
        <span className="divider" aria-hidden="true" />
        <ProfileMenu />
      </div>
    </header>
  )
}
