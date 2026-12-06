import { randomUUID } from 'node:crypto'
import { fallbackCategory, nameError } from '../src/lib/categories.js'
import { saveEvent } from '../src/lib/history.js'
import type { Category } from '../src/types/index.js'
import { clientKey, requireAdmin, roleOf } from './_lib/auth.js'
import { handler, HttpError, json, readJson } from './_lib/http.js'
import { getStore } from './_lib/store.js'

export const GET = handler(async () => json({ categories: await getStore().listCategories() }))

export const POST = handler(async (request) => {
  const { name, color } = await readJson(request)
  if (typeof name !== 'string' || typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) throw new HttpError(400, 'invalid')
  const store = getStore()
  if (roleOf(request) === 'guest' && (await store.hit(`category:${clientKey(request)}`, 3600)) > 10) {
    throw new HttpError(429, 'too_many')
  }
  const problem = nameError(name, await store.listCategories())
  if (problem) throw new HttpError(400, problem)
  const category: Category = { id: `cat-${randomUUID()}`, name: name.trim(), color: color as Category['color'] }
  await store.insertCategory(category)
  return json({ category }, 201)
})

export const DELETE = handler(async (request) => {
  requireAdmin(request)
  const { id } = await readJson(request)
  const store = getStore()
  const categories = await store.listCategories()
  if (typeof id !== 'string' || !categories.some((c) => c.id === id)) throw new HttpError(404, 'not_found')
  const fallback = fallbackCategory(categories, id)
  if (!fallback) throw new HttpError(409, 'last_category')

  const updatedAt = new Date().toISOString()
  const changes = (await store.listEvents())
    .filter((e) => e.categoryId === id)
    .map((before) => {
      const event = { ...before, categoryId: fallback.id, updatedAt, updatedByRole: 'admin' as const }
      const { history } = saveEvent({ events: [before], history: [] }, event, 'admin')
      return { eventId: event.id, event, log: history[0]! }
    })
  await store.apply(changes, id)
  return json({ ok: true })
})
