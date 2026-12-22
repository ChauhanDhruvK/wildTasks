import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { renderGoogle } from '../services/authService'
import Button from '../components/ui/Button'

export default function LoginPage() {
  const { login, error, failedLogout, logout } = useAuth()
  const target = useRef(null)
  const [attempt, retry] = useState(0)
  const [feedback, setFeedback] = useState(error)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    document.title = 'Sign in · wildTasks'
    if (failedLogout) return
    const controller = new AbortController()
    const element = target.current
    let submitted = false
    async function handle(credential) {
      if (submitted || controller.signal.aborted) return
      submitted = true
      element.replaceChildren()
      setLoading(true)
      try {
        if (!credential) throw new Error()
        await login(credential)
      } catch (e) {
        setFeedback(credential ? e.code ? e.message : 'Unable to sign in.' : 'Sign-in cancelled.')
        setLoading(false)
      }
    }
    queueMicrotask(async () => {
      if (controller.signal.aborted) return
      try {
        await renderGoogle(element, handle, controller.signal)
      } catch (e) {
        if (!controller.signal.aborted) setFeedback(e.code ? e.message : 'Could not load Google sign-in. Check your connection.')
      } finally {
        if (!controller.signal.aborted && !submitted) setLoading(false)
      }
    })
    return () => { controller.abort(); element.replaceChildren() }
  }, [attempt, failedLogout, login])

  return <main className="grid min-h-dvh place-items-center bg-surface p-3 sm:p-8">
    <div className="w-full min-w-0 max-w-5xl overflow-hidden rounded-3xl border border-line bg-white shadow-sm">
      <section className="welcome login-forest">
        <div className="mb-6 flex items-center gap-2 text-xl font-bold text-forest">
          <img src="/pine.svg" alt="" className="size-10 rounded-xl bg-forest p-1" />wildTasks
        </div>
        <h1>Welcome to <span>wildTasks</span></h1>
        <p>Manage forest projects, coordinate your team, and track field observations in one place.</p>
      </section>
      <section className="grid justify-items-center gap-4 px-3 py-10 text-center">
        <h2 className="text-xl font-bold">Sign in to your workspace</h2>
        <p className="text-sm text-muted">Authorized users only. Use your registered Google account.</p>
        {loading && !failedLogout && <p role="status">Preparing secure sign-in…</p>}
        <div ref={target} className="max-w-full" />
        {feedback && <p role="alert" className="text-sm text-red-800">{feedback}</p>}
        {failedLogout ? <Button onClick={logout}>Retry logout</Button> :
          !loading && <Button variant="ghost" onClick={() => { setFeedback(''); setLoading(true); retry(n => n + 1) }}>
            Restart sign-in
          </Button>}
      </section>
    </div>
  </main>
}
