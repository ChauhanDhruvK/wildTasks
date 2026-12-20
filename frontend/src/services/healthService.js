import apiClient from './apiClient'

export async function checkHealth(signal, client = apiClient) {
  let backendReady = false
  try {
    const backend = await client.get('health', { signal })
    if (backend.success !== true) return { state: 'offline' }
    backendReady = true
    const { success, data } = await client.get('health/database', { signal })
    if (success && data?.connected === true && data.schemaValid === true) {
      return { state: 'connected' }
    }
    return { state: 'degraded' }
  } catch (error) {
    if (signal?.aborted || error.code === 'CANCELLED') throw error
    return { state: backendReady ? 'degraded' : 'offline', reason: error.code }
  }
}
