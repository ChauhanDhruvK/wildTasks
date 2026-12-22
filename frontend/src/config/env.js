// Vite exposes these values to the browser. Keep all private settings on the server.
// Local development uses a same-origin proxy even with older loopback .env values.
const configured = (import.meta.env.VITE_API_URL?.trim()
  || import.meta.env.VITE_API_BASE_URL?.trim()
  || 'http://127.0.0.1:5000/api').replace(/\/+$/, '')

export const apiUrl = import.meta.env.DEV || window.location.origin === 'http://localhost:5173'
  ? window.location.origin + '/api' : configured

export const environment = import.meta.env.DEV ? 'Development' : 'Production build'
