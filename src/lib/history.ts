import type { DeleteScope, EventItem, HistoryLog, ISODate, UserRole } from '../types/index.js'
import { range, startOfWeek } from './dates.js'
import { occursOn } from './scheduleEngine.js'

export const MAX_HISTORY = 200

export interface AgendaState {
  events: EventItem[]
  /** De más antiguo a más reciente. */
  history: HistoryLog[]
}

const newId = () => `log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

function meta(eventId: string, role: UserRole) {
  return {
    id: newId(),
    eventId,
    role,
    actor: role === 'admin' ? 'Agustín (Admin)' : 'Invitado',
    timestamp: new Date().toISOString(),
  }
}

const append = (history: HistoryLog[], entry: HistoryLog) => [...history, entry].slice(-MAX_HISTORY)

const replace = (events: EventItem[], id: string, next: EventItem | null) => {
  if (!next) return events.filter((e) => e.id !== id)
  return events.some((e) => e.id === id) ? events.map((e) => (e.id === id ? next : e)) : [...events, next]
}

/** Serialización con claves ordenadas, sin los metadatos de edición. */
function fingerprint(event: EventItem) {
  return JSON.stringify({ ...event, updatedAt: undefined, updatedByRole: undefined }, (_, value: unknown) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
      : value,
  )
}

export function saveEvent(state: AgendaState, event: EventItem, role: UserRole): AgendaState {
  const before = state.events.find((e) => e.id === event.id)
  if (before && (role !== 'admin' || fingerprint(before) === fingerprint(event))) return state
  const entry: HistoryLog = before
    ? { ...meta(event.id, role), action: 'update', before, after: event }
    : { ...meta(event.id, role), action: 'create', before: null, after: event }
  return { events: replace(state.events, event.id, event), history: append(state.history, entry) }
}

/** Fechas de inicio que se excluirían al borrar `scope` desde la ocurrencia `date`. */
export function datesInScope(event: EventItem, date: ISODate, scope: Exclude<DeleteScope, 'series'>): ISODate[] {
  const candidates = scope === 'day' ? [date] : range(startOfWeek(date), 7)
  return candidates.filter((d) => occursOn(event, d))
}

export function deleteEvent(state: AgendaState, id: string, scope: DeleteScope, date: ISODate, role: UserRole): AgendaState {
  const before = state.events.find((e) => e.id === id)
  if (!before || role !== 'admin') return state
  let after: EventItem | null = null
  let dates: ISODate[] = []
  if (scope !== 'series') {
    const rule = before.recurrence
    dates = datesInScope(before, date, scope)
    if (rule.type === 'none' || dates.length === 0) return state
    after = {
      ...before,
      recurrence: { ...rule, excludedDates: [...(rule.excludedDates ?? []), ...dates].sort() },
      updatedAt: new Date().toISOString(),
      updatedByRole: role,
    }
  }
  const entry: HistoryLog = { ...meta(id, role), action: 'delete', scope, dates, before, after }
  return { events: replace(state.events, id, after), history: append(state.history, entry) }
}

export const undoneIds = (history: HistoryLog[]) =>
  new Set(history.flatMap((h) => (h.action === 'undo' ? [h.undoneLogId] : [])))

export const canUndo = (entry: HistoryLog, undone: Set<string>) => entry.action !== 'undo' && !undone.has(entry.id)

/** Indica si la misma actividad tuvo cambios posteriores que siguen vigentes. */
export function hasLaterChanges(history: HistoryLog[], entry: HistoryLog) {
  const undone = undoneIds(history)
  return history.slice(history.indexOf(entry) + 1).some((h) => h.eventId === entry.eventId && canUndo(h, undone))
}

function reverted(entry: HistoryLog, current: EventItem | null): EventItem | null {
  // Un borrado parcial se revierte quitando solo sus fechas, sin pisar cambios posteriores.
  if (entry.action === 'delete' && entry.scope !== 'series' && current && current.recurrence.type !== 'none') {
    const rest = (current.recurrence.excludedDates ?? []).filter((d) => !entry.dates.includes(d))
    return { ...current, recurrence: { ...current.recurrence, excludedDates: rest.length ? rest : undefined } }
  }
  return entry.before
}

export function undoChange(state: AgendaState, logId: string, role: UserRole): AgendaState {
  const entry = state.history.find((h) => h.id === logId)
  if (role !== 'admin' || !entry || !canUndo(entry, undoneIds(state.history))) return state
  const current = state.events.find((e) => e.id === entry.eventId) ?? null
  const next = reverted(entry, current)
  const log: HistoryLog = { ...meta(entry.eventId, role), action: 'undo', undoneLogId: logId, before: current, after: next }
  return { events: replace(state.events, entry.eventId, next), history: append(state.history, log) }
}
