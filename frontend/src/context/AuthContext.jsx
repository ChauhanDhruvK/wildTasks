import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { currentAccount, signIn, signOut } from '../services/authService'
import LoadingState from '../components/ui/LoadingState'

export const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)
export const useAdmin = () => useAuth()?.user?.type === 'admin'

export function AuthProvider({ children }) {
  const [state, set] = useState({ checking: true })
  const revision = useRef(0)
  const channel = useRef(null)
  const timer = useRef(null)
  useEffect(() => {
    const controller = new AbortController()
    const expire = () => {
      clearTimeout(timer.current)
      revision.current++
      set({ error: 'Session ended. Please sign in again.' })
    }
    const restore = async () => {
      const step = ++revision.current
      set({ checking: true })
      try {
        const user = await currentAccount(controller.signal)
        if (step === revision.current) set({ user })
      } catch (error) {
        if (step === revision.current) set({ error: error.status === 401 ? '' : error.message })
      }
    }
    // Recheck when the server's remaining lifetime has elapsed, including after
    // another tab extends the session. Do not poll or keep an idle session alive.
    function lifetime(event) {
      clearTimeout(timer.current)
      const step = revision.current
      timer.current = setTimeout(() => {
        if (step === revision.current) restore()
      }, event.detail + 1000)
    }
    window.addEventListener('wildtasks-lifetime', lifetime)
    const pageshow = event => { if (event.persisted) restore() }
    if (window.BroadcastChannel) {
      channel.current = new BroadcastChannel('wildtasks-session')
      channel.current.onmessage = restore
    }
    window.addEventListener('pageshow', pageshow)
    window.addEventListener('wildtasks-expired', expire)
    queueMicrotask(() => { if (!controller.signal.aborted) restore() })
    return () => {
      revision.current++
      clearTimeout(timer.current)
      window.removeEventListener('wildtasks-lifetime', lifetime)
      controller.abort()
      channel.current?.close()
      window.removeEventListener('pageshow', pageshow)
      window.removeEventListener('wildtasks-expired', expire)
    }
  }, [])

  async function login(credential) {
    const step = ++revision.current
    const user = await signIn(credential)
    if (step === revision.current) {
      set({ user })
      channel.current?.postMessage('changed')
    }
  }

  async function logout() {
    clearTimeout(timer.current)
    const step = ++revision.current
    set({ checking: true })
    try {
      await signOut()
      if (step === revision.current) set({})
      channel.current?.postMessage('changed')
    } catch {
      if (step === revision.current) set({ failedLogout: true, error: 'Server logout unconfirmed. Retry before leaving this device.' })
    }
  }

  if (state.checking) return <LoadingState message="Checking your session…" />
  return <AuthContext.Provider value={{ ...state, login, logout }} key={state.user?.userId ?? 'guest'}>
    {children}
  </AuthContext.Provider>
}
