import { randomUUID } from 'node:crypto'
import { deleteEvent, saveEvent } from '../../src/lib/history.js'
import type { EventInput } from '../../src/lib/validation.js'
import type { DeleteScope, EventItem, ISODate, UserRole } from '../../src/types/index.js'
import { clientKey } from './auth.js'
import { HttpError } from './http.js'
import type { Change, Store } from './store.js'

/** Los `prepare*` solo arman el cambio y su registro; `commit` los guarda todos juntos. */
export function prepareCreate(input: EventInput, role: UserRole): Change {
  // Identidad y autoría las decide el servidor: un invitado no puede pisar nada.
  const event: EventItem = { ...input, id: `evt-${randomUUID()}`, createdAt: new Date().toISOString(), createdByRole: role }
  const log = saveEvent({ events: [], history: [] }, event, role).history[0]!
  return { eventId: event.id, event, log }
}

/** Solo Admin: quien llama debe haber verificado la sesión. `null` = no hay cambios. */
export function prepareUpdate(before: EventItem, input: EventInput): Change | null {
  const event: EventItem = {
    ...input,
    id: before.id,
    createdAt: before.createdAt,
    createdByRole: before.createdByRole,
    updatedAt: new Date().toISOString(),
    updatedByRole: 'admin',
  }
  const next = saveEvent({ events: [before], history: [] }, event, 'admin')
  const log = next.history[0]
  return log ? { eventId: event.id, event: next.events[0] ?? null, log } : null
}

/** Solo Admin: quien llama debe haber verificado la sesión. */
export function prepareRemove(before: EventItem, scope: DeleteScope, date: ISODate): Change {
  const next = deleteEvent({ events: [before], history: [] }, before.id, scope, date, 'admin')
  const log = next.history[0]
  if (!log) throw new HttpError(409, 'nothing_to_delete')
  return { eventId: before.id, event: next.events[0] ?? null, log }
}

/** Todo o nada. */
export const commit = (store: Store, changes: Change[]) => (changes.length ? store.apply(changes) : Promise.resolve())

/** Los invitados tienen un tope de altas por hora. */
export async function limitGuestCreations(store: Store, request: Request, count: number) {
  for (let i = 0; i < count; i++) {
    const [mine, all] = [await store.hit(`event:${clientKey(request)}`, 3600), await store.hit('event:all', 3600)]
    if (mine > 20 || all > 100) throw new HttpError(429, 'too_many')
  }
}

export async function createEvent(store: Store, request: Request, input: EventInput, role: UserRole) {
  if (role === 'guest') await limitGuestCreations(store, request, 1)
  const change = prepareCreate(input, role)
  await commit(store, [change])
  return change.event!
}

export async function updateEvent(store: Store, before: EventItem, input: EventInput) {
  await commit(store, [prepareUpdate(before, input)].filter((c) => c !== null))
}

export async function removeEvent(store: Store, before: EventItem, scope: DeleteScope, date: ISODate) {
  await commit(store, [prepareRemove(before, scope, date)])
}
