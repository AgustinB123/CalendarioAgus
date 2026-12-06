export type PinResult = 'ok' | 'invalid' | 'locked' | 'unavailable'

/** El PIN se compara en el servidor, que responde con una cookie `HttpOnly`. */
export async function verifyPin(pin: string): Promise<PinResult> {
  try {
    const response = await fetch('/api/auth/verify-pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }),
    })
    if (response.status === 401) return 'invalid'
    if (response.status === 429) return 'locked'
    if (!response.ok) return 'unavailable'
    const body: unknown = await response.json()
    const ok = typeof body === 'object' && body !== null && 'ok' in body && body.ok === true
    return ok ? 'ok' : 'unavailable'
  } catch {
    return 'unavailable'
  }
}
