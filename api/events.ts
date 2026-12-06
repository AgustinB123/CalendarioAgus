import { isDate, parseEventInput, type EventInput } from '../src/lib/validation.js'
import type { DeleteScope, EventItem } from '../src/types/index.js'
import { createEvent, removeEvent, updateEvent } from './_lib/agendaActions.js'
import { requireAdmin, roleOf } from './_lib/auth.js'
import { handler, HttpError, json, readJson } from './_lib/http.js'
import { getStore, type Store } from './_lib/store.js'

export const GET = handler(async () => {
  const store = getStore()
  return json({ events: await store.listEvents(), demo: store.demo })
})

async function validInput(store: Store, raw: unknown): Promise<EventInput> {
  const input = parseEventInput(raw)
  if (!input) throw new HttpError(400, 'invalid')
  if (!(await store.listCategories()).some((c) => c.id === input.categoryId)) throw new HttpError(400, 'unknown_category')
  return input
}

async function find(store: Store, id: unknown): Promise<EventItem> {
  const event = (await store.listEvents()).find((e) => e.id === id)
  if (!event) throw new HttpError(404, 'not_found')
  return event
}

export const POST = handler(async (request) => {
  const body = await readJson(request)
  const role = roleOf(request)
  const store = getStore()
  const event = await createEvent(store, request, await validInput(store, body.event), role)
  return json({ event }, 201)
})

export const PATCH = handler(async (request) => {
  requireAdmin(request)
  const body = await readJson(request)
  const store = getStore()
  const before = await find(store, body.id)
  await updateEvent(store, before, await validInput(store, body.event))
  return json({ ok: true })
})

export const DELETE = handler(async (request) => {
  requireAdmin(request)
  const { id, scope, date } = await readJson(request)
  if (!['day', 'week', 'series'].includes(scope as string) || !isDate(date)) throw new HttpError(400, 'invalid')
  const store = getStore()
  const before = await find(store, id)
  await removeEvent(store, before, scope as DeleteScope, date)
  return json({ ok: true })
})
