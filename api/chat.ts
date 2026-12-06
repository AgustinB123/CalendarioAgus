import type { Category, EventItem, UserRole } from '../src/types/index.js'
import { clientKey, roleOf } from './_lib/auth.js'
import { ADMIN_ONLY, buildActions, checkAvailability, execute, Invalid, isConfirmation, MAX_BATCH, propose, readPending, summarize, WRITE_TOOLS, type Call } from './_lib/chatActions.js'
import { adminIndex, agendaContext, systemPrompt } from './_lib/chatContext.js'
import { asksForInternals, outOfTokens, REFUSAL, safeReply } from './_lib/chatGuard.js'
import { toolsFor } from './_lib/chatTools.js'
import { handler, HttpError, json, readJson } from './_lib/http.js'
import { getStore } from './_lib/store.js'

// llama-3.3-70b-versatile fue retirado por Groq en agosto de 2026.
const DEFAULT_MODEL = 'openai/gpt-oss-120b'
const GUEST_BLOCK = 'En modo Invitado no puedo editar, mover ni borrar actividades: solo Agustín Brites, en Modo Admin, puede hacerlo. Sí puedo mostrarte horarios libres o ayudarte a agendar algo nuevo.'
const MAX_ROUNDS = 3

/** El proveedor agotó el cupo de tokens o de pedidos. */
class OutOfTokens extends Error {
  seconds: number
  constructor(seconds: number) {
    super('out_of_tokens')
    this.seconds = seconds
  }
}

interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

interface ToolCall {
  id: string
  type: 'function'
  function: { name: string; arguments: string }
}

interface ModelMessage {
  content?: string | null
  tool_calls?: ToolCall[]
}

function parseMessages(value: unknown): ChatMessage[] {
  if (!Array.isArray(value) || value.length === 0) throw new HttpError(400, 'invalid')
  const messages = value.slice(-20).map((m: unknown) => {
    const { role, content } = (m ?? {}) as Record<string, unknown>
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string' || !content.trim()) throw new HttpError(400, 'invalid')
    return { role, content: content.slice(0, role === 'user' ? 300 : 2500) } as ChatMessage
  })
  if (messages.at(-1)!.role !== 'user') throw new HttpError(400, 'invalid')
  return messages
}

async function askGroq(apiKey: string, messages: object[], tools: object[]): Promise<ModelMessage> {
  const model = process.env.GROQ_MODEL || DEFAULT_MODEL
  let response: Response
  try {
    response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages,
        tools,
        temperature: 0.2,
        max_completion_tokens: 2000,
        ...(model.includes('gpt-oss') && { reasoning_effort: 'low' }),
      }),
      signal: AbortSignal.timeout(15_000),
    })
  } catch {
    throw new HttpError(502, 'assistant_unavailable')
  }
  if (!response.ok) {
    // Solo estado y detalle de Groq; nunca la clave.
    console.error(`Groq ${response.status}: ${(await response.text()).slice(0, 300)}`)
    if (response.status === 429) throw new OutOfTokens(Number(response.headers.get('retry-after')))
    throw new HttpError(response.status === 413 ? 429 : 502, 'assistant_unavailable')
  }
  const data = (await response.json()) as { choices?: { message?: ModelMessage }[] }
  const message = data.choices?.[0]?.message
  if (!message) throw new HttpError(502, 'assistant_unavailable')
  return message
}

/** Deja que el modelo consulte o proponga. Nunca escribe en la base. */
async function converse(apiKey: string, system: string, history: ChatMessage[], role: UserRole, events: EventItem[], categories: Category[]) {
  const messages: object[] = [{ role: 'system', content: system }, ...history]
  const tools = toolsFor(role, categories)
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const answer = await askGroq(apiKey, messages, tools)
    const calls = (answer.tool_calls ?? []).slice(0, MAX_BATCH)
    if (!calls.length) {
      const reply = answer.content?.replaceAll('**', '').trim().slice(0, 3000)
      if (!reply) break
      return { reply: safeReply(reply) }
    }
    if (role !== 'admin' && calls.some((c) => ADMIN_ONLY.includes(c.function.name))) return { reply: GUEST_BLOCK }

    const results = new Map<string, unknown>()
    const writes: Call[] = []
    for (const call of calls) {
      const { name } = call.function
      try {
        const args = JSON.parse(call.function.arguments || '{}') as Record<string, unknown>
        if (name === 'check_availability') results.set(call.id, checkAvailability(args, events))
        else if (WRITE_TOOLS.includes(name)) writes.push({ name, args })
        else results.set(call.id, { error: 'Herramienta desconocida.' })
      } catch (error) {
        if (!(error instanceof Invalid || error instanceof SyntaxError)) throw error
        results.set(call.id, { error: error.message })
      }
    }
    if (writes.length) {
      try {
        const actions = buildActions(writes, events, categories)
        return { reply: summarize(actions, events, categories), pending: propose(actions, role) }
      } catch (error) {
        if (!(error instanceof Invalid)) throw error
        for (const call of calls) if (WRITE_TOOLS.includes(call.function.name)) results.set(call.id, { error: error.message })
      }
    }
    messages.push(
      { role: 'assistant', content: answer.content ?? '', tool_calls: calls },
      ...calls.map((call) => ({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(results.get(call.id) ?? { error: 'Sin resultado.' }) })),
    )
  }
  return { reply: 'No pude armarlo. ¿Me repetís los datos?' }
}

export const POST = handler(async (request) => {
  const body = await readJson(request)
  const history = parseMessages(body.messages)
  const role = roleOf(request)
  const store = getStore()
  const pending = body.pending === undefined ? null : readPending(body.pending, role)

  // La confirmación la resuelve el servidor, sin pasar por el modelo.
  if (pending && isConfirmation(history.at(-1)!.content)) {
    return json({ reply: await execute(pending, store, request), mutated: true })
  }

  if (asksForInternals(history.at(-1)!.content)) return json({ reply: REFUSAL })

  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) throw new HttpError(503, 'assistant_unconfigured')
  // Protege la cuota de la clave frente a abusos.
  const mine = await store.hit(`chat:${clientKey(request)}`, 3600)
  const all = role === 'guest' ? await store.hit('chat:guests', 3600) : 0
  if (mine > (role === 'admin' ? 120 : 40) || all > 200) throw new HttpError(429, 'too_many')

  const [events, categories] = await Promise.all([store.listEvents(), store.listCategories()])
  const system = systemPrompt(
    role,
    agendaContext(events, categories),
    role === 'admin' ? adminIndex(events) : '',
    pending ? JSON.stringify(pending.actions) : '',
  )
  try {
    return json(await converse(apiKey, system, history, role, events, categories))
  } catch (error) {
    if (!(error instanceof OutOfTokens)) throw error
    // La propuesta sin confirmar se conserva: confirmar no gasta tokens.
    return json({ reply: outOfTokens(error.seconds), pending: pending ? body.pending : undefined })
  }
})
