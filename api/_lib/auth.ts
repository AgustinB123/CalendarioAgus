import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import type { UserRole } from '../../src/types/index.js'
import { HttpError } from './http.js'

const COOKIE = 'agenda_admin'
const SESSION_SECONDS = 8 * 60 * 60

function secrets() {
  const pin = process.env.ADMIN_PIN
  const secret = process.env.AUTH_SECRET
  if (!pin || !/^\d{4}$/.test(pin) || !secret || secret.length < 32) throw new HttpError(503, 'unconfigured')
  // Cambiar el PIN o el secreto invalida las sesiones abiertas.
  return { pin, key: `${secret}:${pin}` }
}

const digest = (value: string) => createHash('sha256').update(value).digest()
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b))
const sign = (payload: string, key: string) => createHmac('sha256', key).update(payload).digest('base64url')

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')

/** Dato firmado que viaja por el cliente sin que pueda alterarlo. La firma no sirve como sesión. */
export function seal(value: unknown) {
  const body = encode(value)
  return `${body}.${sign(`seal:${body}`, secrets().key)}`
}

export function unseal(token: unknown): unknown {
  if (typeof token !== 'string' || token.length > 12_000) return null
  const [body = '', signature = ''] = token.split('.')
  if (!same(signature, sign(`seal:${body}`, secrets().key))) return null
  return JSON.parse(Buffer.from(body, 'base64url').toString()) as unknown
}

export const checkPin = (pin: string) => same(pin, secrets().pin)

function cookie(request: Request, value: string, maxAge: number) {
  const https = request.headers.get('x-forwarded-proto') === 'https' || new URL(request.url).protocol === 'https:'
  // `Secure` se omite solo en http://localhost, donde Safari rechazaría la cookie.
  return `${COOKIE}=${value}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${https ? '; Secure' : ''}`
}

export function sessionCookie(request: Request) {
  const expires = String(Math.floor(Date.now() / 1000) + SESSION_SECONDS)
  return cookie(request, `${expires}.${sign(expires, secrets().key)}`, SESSION_SECONDS)
}

export const clearCookie = (request: Request) => cookie(request, '', 0)

export function verifyAdmin(request: Request): boolean {
  const token = request.headers.get('cookie')?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)
  if (!token) return false
  const [expires = '', signature = ''] = token.split('.')
  return same(signature, sign(expires, secrets().key)) && Number(expires) > Date.now() / 1000
}

export function requireAdmin(request: Request) {
  if (!verifyAdmin(request)) throw new HttpError(401, 'unauthorized')
}

/** Rol de la petición; sin configuración de admin todos son invitados. */
export function roleOf(request: Request): UserRole {
  try {
    return verifyAdmin(request) ? 'admin' : 'guest'
  } catch {
    return 'guest'
  }
}

/** Identificador anónimo del origen. En Vercel el encabezado lo fija la plataforma. */
export function clientKey(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
  return digest(ip).toString('hex').slice(0, 32)
}
