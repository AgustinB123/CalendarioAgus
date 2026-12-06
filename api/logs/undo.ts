import { reassignOrphans } from '../../src/lib/categories.js'
import { MAX_HISTORY, undoChange } from '../../src/lib/history.js'
import { requireAdmin } from '../_lib/auth.js'
import { handler, HttpError, json, readJson } from '../_lib/http.js'
import { getStore } from '../_lib/store.js'

export const POST = handler(async (request) => {
  requireAdmin(request)
  const { logId } = await readJson(request)
  if (typeof logId !== 'string') throw new HttpError(400, 'invalid')
  const store = getStore()
  const [events, history, categories] = await Promise.all([store.listEvents(), store.listLogs(MAX_HISTORY), store.listCategories()])

  const state = { events, history }
  const next = undoChange(state, logId, 'admin')
  if (next === state) throw new HttpError(409, 'cannot_undo')
  const log = next.history.at(-1)!
  const restored = next.events.find((e) => e.id === log.eventId)
  // Si la categoría de la actividad restaurada ya no existe, va a la de respaldo.
  const event = restored ? reassignOrphans([restored], categories)[0]! : null
  await store.apply([{ eventId: log.eventId, event, log: { ...log, after: event } as typeof log }])
  return json({ ok: true })
})
