import { requireAdmin } from '../_lib/auth.js'
import { pushPublicKey } from '../_lib/channels.js'
import { handler, HttpError, json, readJson } from '../_lib/http.js'
import { getStore } from '../_lib/store.js'

// El servidor hará pedidos a esta dirección: solo se aceptan servicios de push conocidos.
const PUSH_HOSTS = ['fcm.googleapis.com', 'push.services.mozilla.com', 'push.apple.com', 'notify.windows.com']

function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 1000) return false
  const url = URL.parse(value)
  return url?.protocol === 'https:' && PUSH_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`))
}

const isKey = (value: unknown): value is string => typeof value === 'string' && /^[\w+/=-]{10,200}$/.test(value)

/** Clave pública que el navegador necesita para suscribirse. */
export const GET = handler(async (request) => {
  requireAdmin(request)
  return json({ publicKey: pushPublicKey() })
})

export const POST = handler(async (request) => {
  requireAdmin(request)
  const { subscription } = await readJson(request)
  const { endpoint, keys } = (subscription ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }
  if (!isPushEndpoint(endpoint) || !isKey(keys?.p256dh) || !isKey(keys?.auth)) throw new HttpError(400, 'invalid')
  await getStore().saveSubscription({ endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } })
  return json({ ok: true }, 201)
})
