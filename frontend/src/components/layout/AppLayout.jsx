import { useEffect, useRef, useState } from 'react'
import { matchPath, Outlet, useLocation } from 'react-router-dom'
import { navigation } from '../../config/navigation'
import useBackendHealth from '../../hooks/useBackendHealth'
import ErrorBoundary from '../common/ErrorBoundary'
import Sidebar from './Sidebar'
import MobileSidebar from './MobileSidebar'
import Header from './Header'

const extraPages = { '/profile': { label: 'My Profile' }, '/access-denied': { label: 'Access denied' } }

export default function AppLayout() {
  const [collapsed, setCollapsed] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const health = useBackendHealth()
  const { pathname } = useLocation()
  const page = navigation.find(item => matchPath(item.path, pathname)) ?? extraPages[pathname]
  const main = useRef(null)
  const previousPath = useRef(pathname)

  useEffect(() => {
    document.title = (page?.label ?? 'Page not found') + ' · wildTasks'
    setDrawerOpen(false)
    if (previousPath.current !== pathname) {
      window.scrollTo(0, 0)
      if (previousPath.current !== '/') main.current.focus({ preventScroll: true })
      previousPath.current = pathname
    }
  }, [pathname, page])

  return (
    <div className={`app-shell ${collapsed ? 'is-collapsed' : ''}`}>
      <a href="#main" className="skip">Skip to main content</a>
      <aside className="desktop-sidebar" id="desktop-sidebar">
        <Sidebar collapsed={collapsed} />
      </aside>
      {drawerOpen && <MobileSidebar onClose={() => setDrawerOpen(false)} />}
      <div className="min-w-0">
        <Header title={page?.label ?? 'Page not found'} health={health}
          collapsed={collapsed} onCollapse={() => setCollapsed(value => !value)}
          drawerOpen={drawerOpen} onOpen={() => setDrawerOpen(true)} />
        <main ref={main} id="main" tabIndex={-1} className="main-content">
          <ErrorBoundary key={pathname}>
            <Outlet context={{ health, page }} />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  )
}
