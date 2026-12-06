import { randomUUID } from 'node:crypto'
import { deleteEvent, saveEvent, type AgendaState } from '../../src/lib/history.js'
import type { EventInput } from '../../src/lib/validation.js'
import type { DeleteScope, EventItem, ISODate, UserRole } from '../../src/types/index.js'
import { clientKey } from './auth.js'
import { HttpError } from './http.js'
import type { Store } from './store.js'

/** Guarda el resultado de una operación; si no hubo registro nuevo, no cambió nada. */
async function commit(store: Store, eventId: string, next: AgendaState) {
  const log = next.history[0]
  if (log) await store.apply([{ eventId, event: next.events.find((e) => e.id === eventId) ?? null, log }])
}

export async function createEvent(store: Store, request: Request, input: EventInput, role: UserRole) {
  if (role === 'guest') {
    const [mine, all] = [await store.hit(`event:${clientKey(request)}`, 3600), await store.hit('event:all', 3600)]
    if (mine > 20 || all > 100) throw new HttpError(429, 'too_many')
  }
  // Identidad y autoría las decide el servidor: un invitado no puede pisar nada.
  const event: EventItem = { ...input, id: `evt-${randomUUID()}`, createdAt: new Date().toISOString(), createdByRole: role }
  await commit(store, event.id, saveEvent({ events: [], history: [] }, event, role))
  return event
}

/** Solo Admin: quien llama debe haber verificado la sesión. */
export async function updateEvent(store: Store, before: EventItem, input: EventInput) {
  const event: EventItem = {
    ...input,
    id: before.id,
    createdAt: before.createdAt,
    createdByRole: before.createdByRole,
    updatedAt: new Date().toISOString(),
    updatedByRole: 'admin',
  }
  await commit(store, event.id, saveEvent({ events: [before], history: [] }, event, 'admin'))
}

/** Solo Admin: quien llama debe haber verificado la sesión. */
export async function removeEvent(store: Store, before: EventItem, scope: DeleteScope, date: ISODate) {
  const next = deleteEvent({ events: [before], history: [] }, before.id, scope, date, 'admin')
  if (!next.history.length) throw new HttpError(409, 'nothing_to_delete')
  await commit(store, before.id, next)
}
