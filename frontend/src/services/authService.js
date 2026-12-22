import client, { ApiError } from './apiClient'
import { isUuid } from './responseChecks'

async function account(request) {
  const { data } = await request
  if (!isUuid(data?.userId) || typeof data.email !== 'string' || typeof data.mobile !== 'string'
    || !['admin', 'user'].includes(data.type)) throw new ApiError('INVALID_RESPONSE', 'Unable to verify your account.')
  return data
}

export const currentAccount = signal => account(client.get('auth/me', { signal }))
export const signIn = credential => account(client.post('auth/google', { credential }))
export const signOut = () => client.post('auth/logout', {})

let sdk
function identityServices() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id)
  return sdk ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const timer = setTimeout(() => reject(new Error()), 12000)
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = () => { clearTimeout(timer); resolve(window.google.accounts.id) }
    script.onerror = () => { clearTimeout(timer); reject(new Error()) }
    document.head.append(script)
  }).catch(error => { sdk = null; throw error })
}

export async function renderGoogle(target, callback, signal) {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim()
  if (!clientId) throw new ApiError('AUTH_UNAVAILABLE', 'Google sign-in needs local configuration.')
  const [{ data }, gis] = await Promise.all([client.post('auth/challenge', {}, { signal }), identityServices()])
  if (signal.aborted) return
  if (typeof data?.nonce !== 'string' || !data.nonce) throw new Error()
  gis.initialize({
    client_id: clientId, nonce: data.nonce, auto_select: false,
    callback: result => { if (!signal.aborted) callback(result?.credential) },
  })
  gis.renderButton(target, { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with' })
}
