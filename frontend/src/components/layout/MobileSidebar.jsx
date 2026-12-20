import { useEffect } from 'react'
import { DialogSurface } from '../ui/Modal'
import Sidebar from './Sidebar'

export default function MobileSidebar({ onClose }) {
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)')
    const checkWidth = () => { if (desktop.matches) onClose() }
    desktop.addEventListener('change', checkWidth)
    return () => desktop.removeEventListener('change', checkWidth)
  }, [onClose])

  return (
    <DialogSurface id="mobile-navigation" className="drawer" aria-label="Navigation menu" onClose={onClose}>
      <Sidebar onClose={onClose} />
    </DialogSurface>
  )
}
