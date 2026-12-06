import { checkPin, clearCookie, clientKey, sessionCookie, verifyAdmin } from '../_lib/auth.js'
import { handler, HttpError, json, readJson } from '../_lib/http.js'
import { getStore } from '../_lib/store.js'

const PER_CLIENT = { max: 5, seconds: 15 * 60 }
const GLOBAL = { max: 30, seconds: 60 * 60 }

/** ¿Hay una sesión de admin abierta? */
export const GET = handler(async (request) => {
  let admin = false
  try {
    admin = verifyAdmin(request)
  } catch {
    // Sin configuración no hay sesión posible.
  }
  return json({ admin })
})

export const POST = handler(async (request) => {
  const { pin } = await readJson(request)
  if (typeof pin !== 'string' || !/^\d{4}$/.test(pin)) throw new HttpError(400, 'bad_pin')
  const ok = checkPin(pin)

  // Cada intento se cuenta antes de responder, para que no sirva probar en paralelo.
  const store = getStore()
  const client = `pin:${clientKey(request)}`
  const [mine, all] = await Promise.all([store.hit(client, PER_CLIENT.seconds), store.hit('pin:all', GLOBAL.seconds)])
  if (mine > PER_CLIENT.max || all > GLOBAL.max) throw new HttpError(429, 'locked')
  if (!ok) throw new HttpError(401, 'invalid')

  await Promise.all([store.clearHits(client), store.clearHits('pin:all')])
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(request) })
})

export const DELETE = handler(async (request) => json({ ok: true }, 200, { 'Set-Cookie': clearCookie(request) }))
