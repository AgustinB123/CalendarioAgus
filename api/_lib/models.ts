import { HttpError } from './http.js'

export interface ToolCall {
  id: string
  type: 'function'
  function: { name: string; arguments: string }
}

export interface ModelMessage {
  content?: string | null
  tool_calls?: ToolCall[]
}

interface Provider {
  /** Nombre que se registra en el log. */
  label: string
  url: string
  key: string
  model: string
  /** Parámetros que cambian de un proveedor a otro. */
  extra: object
}

// llama-3.3-70b-versatile fue retirado por Groq en agosto de 2026.
const GROQ_MODEL = 'openai/gpt-oss-120b'
// gemini-2.5-flash ya no está disponible para cuentas nuevas (Google responde 404).
const GEMINI_MODEL = 'gemini-3.5-flash-lite'
const TIMEOUT_MS = 12_000

/** Todos los proveedores fallaron. `limited` = todos se quedaron sin cupo (429), no hubo otro error. */
export class AllProvidersFailed extends Error {
  limited: boolean
  seconds: number
  constructor(limited: boolean, seconds: number) {
    super('providers_failed')
    this.limited = limited
    this.seconds = seconds
  }
}

/** Gemini primero; Groq, si hay clave, como respaldo. */
function providers(): Provider[] {
  const { GROQ_API_KEY: groq, GROQ_MODEL: groqModel, GEMINI_API_KEY: gemini, GEMINI_MODEL: geminiModel } = process.env
  const model = groqModel || GROQ_MODEL
  const list: Provider[] = []
  if (gemini) {
    list.push({
      label: 'gemini',
      url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
      key: gemini,
      model: geminiModel || GEMINI_MODEL,
      extra: { max_tokens: 2000, reasoning_effort: 'low' },
    })
  }
  if (groq) {
    list.push({
      label: list.length ? 'groq-fallback' : 'groq',
      url: 'https://api.groq.com/openai/v1/chat/completions',
      key: groq,
      model,
      extra: { max_completion_tokens: 2000, ...(model.includes('gpt-oss') && { reasoning_effort: 'low' }) },
    })
  }
  return list
}

export const hasModel = () => providers().length > 0

class Failure extends Error {
  status: number
  retryAfter: number
  /** Mensaje de la API, sin claves, para el log del servidor. */
  detail: string
  constructor(status: number, retryAfter = 0, detail = '') {
    super('provider_failed')
    this.status = status
    this.retryAfter = retryAfter
    this.detail = detail
  }
}

/** Mensaje de error tal como lo informa la API (Google lo envía a veces dentro de una lista). */
function apiMessage(body: string) {
  try {
    const data = JSON.parse(body) as { error?: { message?: string } } | { error?: { message?: string } }[]
    const message = (Array.isArray(data) ? data[0] : data)?.error?.message
    if (message) return message
  } catch {
    // No era JSON: se usa el texto tal cual.
  }
  return body
}

/** Quita cualquier clave antes de escribir al log. */
function clean(text: string) {
  let out = text
  for (const key of [process.env.GEMINI_API_KEY, process.env.GROQ_API_KEY]) if (key) out = out.split(key).join('[clave]')
  return out.replace(/(AIza[\w-]{20,}|gsk_\w{10,}|Bearer\s+\S+)/g, '[clave]').replace(/\s+/g, ' ').trim().slice(0, 500)
}

async function call(provider: Provider, messages: object[], tools: object[]): Promise<ModelMessage> {
  let response: Response
  try {
    response = await fetch(provider.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${provider.key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: provider.model, messages, tools, temperature: 0.2, ...provider.extra }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    // Timeout o red caída.
    throw new Failure(0)
  }
  if (!response.ok) {
    const detail = clean(apiMessage(await response.text().catch(() => '')))
    throw new Failure(response.status, Number(response.headers.get('retry-after')) || 0, detail)
  }
  const message = ((await response.json().catch(() => null)) as { choices?: { message?: ModelMessage }[] } | null)?.choices?.[0]?.message
  if (!message) throw new Failure(502)
  // Algunos proveedores devuelven la llamada sin identificador: se lo asignamos.
  const calls = message.tool_calls?.map((c, i) => ({ ...c, id: c.id || `call_${i}`, type: 'function' as const }))
  return { content: message.content, ...(calls?.length && { tool_calls: calls }) }
}

/** Estado de una consulta: un proveedor caído no se reintenta en las rondas siguientes. */
export interface Attempt {
  down: Set<string>
  failures: Failure[]
}

export const newAttempt = (): Attempt => ({ down: new Set(), failures: [] })

/**
 * Pide la respuesta al primer proveedor que funcione. En el log solo van el proveedor y
 * el estado HTTP: nunca claves, mensajes ni datos de la agenda.
 */
export async function askModel(attempt: Attempt, messages: object[], tools: object[]): Promise<ModelMessage> {
  for (const provider of providers()) {
    if (attempt.down.has(provider.label)) continue
    try {
      const answer = await call(provider, messages, tools)
      console.info(`AgusBot: respondió ${provider.label}`)
      return answer
    } catch (error) {
      if (!(error instanceof Failure)) throw error
      attempt.down.add(provider.label)
      attempt.failures.push(error)
      // Estado y mensaje exacto de la API, para verlos en los registros del servidor.
      console.error(`AgusBot: ${provider.label} (${provider.model}) falló: HTTP ${error.status === 0 ? 'timeout o red' : error.status}${error.detail ? ` · ${error.detail}` : ''}`)
    }
  }
  // «Sin tokens» solo si todos fallaron por límite; un 404 o 400 es un problema de configuración.
  const limited = attempt.failures.length > 0 && attempt.failures.every((f) => f.status === 429 || f.status === 413)
  throw new AllProvidersFailed(limited, Math.max(0, ...attempt.failures.map((f) => f.retryAfter)))
}

export const unavailable = () => new HttpError(502, 'assistant_unavailable')
