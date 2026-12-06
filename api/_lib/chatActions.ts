import { randomUUID } from 'node:crypto'
import { diffDays, longDate, now, toMinutes, toTime } from '../../src/lib/dates.js'
import { datesInScope } from '../../src/lib/history.js'
import { findConflicts, freeSlots, getDay } from '../../src/lib/scheduleEngine.js'
import { isDate, parseEventInput, type EventInput } from '../../src/lib/validation.js'
import type { Category, DeleteScope, EventItem, ISODate, UserRole } from '../../src/types/index.js'
import { createEvent, removeEvent, updateEvent } from './agendaActions.js'
import { seal, unseal } from './auth.js'
import { HttpError } from './http.js'
import type { Store } from './store.js'

type Args = Record<string, unknown>

export type Action =
  | { kind: 'create'; input: EventInput }
  | { kind: 'update'; id: string; version: string; input: EventInput }
  | { kind: 'delete'; id: string; version: string; scope: DeleteScope; date: ISODate }

interface Pending {
  action: Action
  role: UserRole
  nonce: string
  expires: number
}

/** Error de datos que el modelo puede corregir o preguntar. */
export class Invalid extends Error {}

const PENDING_SECONDS = 10 * 60
const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const version = (e: EventItem) => e.updatedAt ?? e.createdAt

function find(events: EventItem[], id: unknown) {
  const event = events.find((e) => e.id === id)
  if (!event) throw new Invalid('No existe una actividad con ese eventId.')
  return event
}

/** Combina lo que mandó el modelo con la actividad existente (si la hay) y lo valida. */
function buildInput(args: Args, categories: Category[], base?: EventItem): EventInput {
  const date = args.date ?? base?.startDate
  if (!isDate(date)) throw new Invalid('Falta la fecha en formato YYYY-MM-DD.')
  if (date !== base?.startDate && date < now().date) throw new Invalid(`La fecha ${date} ya pasó; hoy es ${now().date}.`)

  let schedule: unknown = base?.schedule
  if (args.allDay === true) schedule = { allDay: true, endDayOffset: 0 }
  else if (args.startTime !== undefined || args.endTime !== undefined || !base) {
    const previous = base && !base.schedule.allDay ? base.schedule : undefined
    const start = args.startTime ?? previous?.startTime
    let end = args.endTime ?? previous?.endTime
    if (typeof start !== 'string' || typeof end !== 'string') throw new Invalid('Faltan la hora de inicio y la de fin (HH:mm).')
    if (end === '00:00') end = '24:00'
    // Si termina antes de empezar, cruza la medianoche.
    schedule = { allDay: false, startTime: start, endTime: end, endDayOffset: (end as string) <= start ? 1 : 0 }
  }

  const categoryId = args.categoryId ?? base?.categoryId
  if (!categories.some((c) => c.id === categoryId)) throw new Invalid('Falta una categoría válida: preguntá cuál de la lista.')
  const reminder = args.reminder as Args | undefined
  const input = parseEventInput({
    title: args.title ?? base?.title,
    categoryId,
    startDate: date,
    schedule,
    recurrence: args.recurrence ? { interval: 1, ...(args.recurrence as Args) } : (base?.recurrence ?? { type: 'none' }),
    allowOverlap: base?.allowOverlap ?? false,
    location: args.location ?? base?.location,
    description: args.notes ?? base?.description,
    reminder: reminder ? { enabled: true, ...reminder } : base?.reminder,
  })
  if (!input) throw new Invalid('Datos incompletos o inválidos: revisá título (máx. 80), horas HH:mm, repetición y recordatorio.')
  return input
}

/** Choques desde hoy en adelante, excluyendo la propia actividad. */
function conflicts(input: EventInput, events: EventItem[], id = 'draft') {
  const probe: EventItem = { ...input, id, createdAt: '', createdByRole: 'guest' }
  const today = now().date
  const horizon = Math.max(0, diffDays(input.startDate, today)) + 90
  return findConflicts(probe, events, horizon).filter((c) => c.date >= today)
}

function overlapNote(input: EventInput, events: EventItem[], id?: string) {
  const list = conflicts(input, events, id)
  if (!list.length) return 'Sin superposiciones.'
  const shown = list.slice(0, 3).map((c) => `${c.title} (${longDate(c.date)}, ${toTime(c.start)}-${toTime(c.end)})`)
  return `⚠ Se superpone con: ${shown.join('; ')}${list.length > 3 ? ` y ${list.length - 3} más` : ''}.`
}

/** Consulta de disponibilidad que el modelo puede usar antes de proponer. */
export function checkAvailability(args: Args, events: EventItem[]) {
  const { date, startTime, endTime } = args
  if (!isDate(date)) throw new Invalid('Falta la fecha en formato YYYY-MM-DD.')
  const segments = getDay(events, date)
  const time = /^([01]\d|2[0-3]):[0-5]\d$/
  const timed = typeof startTime === 'string' && typeof endTime === 'string' && time.test(startTime) && (time.test(endTime) || endTime === '24:00')
  return {
    fecha: date,
    yaPaso: date < now().date,
    superpuestas: timed
      ? segments.filter((s) => !s.allDay && s.start < toMinutes(endTime as '00:00') && toMinutes(startTime as '00:00') < s.end).map((s) => s.event.title)
      : undefined,
    libre: freeSlots(segments).map((f) => `${toTime(f.start)}-${toTime(f.end)}`),
  }
}

export function buildAction(tool: string, args: Args, events: EventItem[], categories: Category[]): Action {
  if (tool === 'create_event') {
    const input = buildInput(args, categories)
    return { kind: 'create', input: { ...input, allowOverlap: conflicts(input, events).length > 0 } }
  }
  const before = find(events, args.eventId)
  if (tool === 'update_event') {
    const input = buildInput(args, categories, before)
    const overlaps = conflicts(input, events, before.id).length > 0
    return { kind: 'update', id: before.id, version: version(before), input: { ...input, allowOverlap: input.allowOverlap || overlaps } }
  }
  const recurring = before.recurrence.type !== 'none'
  const scope = recurring ? args.scope : 'series'
  if (scope !== 'day' && scope !== 'week' && scope !== 'series') {
    throw new Invalid('La actividad se repite: preguntá si borrar solo ese día, esa semana o toda la serie.')
  }
  const date = args.date ?? before.startDate
  if (!isDate(date)) throw new Invalid('Falta la fecha de la ocurrencia (YYYY-MM-DD).')
  if (scope !== 'series' && !datesInScope(before, date, scope).length) throw new Invalid(`La actividad no ocurre en ese período (${date}).`)
  return { kind: 'delete', id: before.id, version: version(before), scope, date }
}

function describe(input: EventInput, categories: Category[]) {
  const { schedule, recurrence: r, reminder } = input
  const when = schedule.allDay
    ? 'todo el día'
    : `${schedule.startTime} a ${schedule.endTime}${schedule.endDayOffset ? ' (termina otro día)' : ''}`
  const until = 'until' in r && r.until ? ` hasta el ${longDate(r.until)}` : ''
  const repeat =
    r.type === 'daily' ? `cada ${r.interval === 1 ? 'día' : `${r.interval} días`}${until}`
    : r.type === 'weekly' ? `${r.weekdays.map((d) => DAYS[d]).join(', ')}, cada ${r.interval === 1 ? 'semana' : `${r.interval} semanas`}${until}`
    : r.type === 'dateRange' ? `todos los días${until}`
    : r.type === 'specificDates' ? `también ${r.dates.map(longDate).join(', ')}`
    : ''
  return [
    `• ${input.title} (${categories.find((c) => c.id === input.categoryId)?.name})`,
    `• ${longDate(input.startDate)} ${input.startDate.slice(0, 4)}, ${when}`,
    repeat && `• Repite: ${repeat}`,
    input.location && `• Lugar: ${input.location}`,
    input.description && `• Notas: ${input.description}`,
    reminder?.enabled && `• Recordatorio: ${reminder.minutesBefore} min antes (${reminder.channels.join(', ')}). Todavía no se envían solos.`,
  ].filter(Boolean).join('\n')
}

/** El resumen lo escribe el servidor: muestra exactamente lo que se va a ejecutar. */
export function summarize(action: Action, events: EventItem[], categories: Category[]) {
  if (action.kind === 'create') {
    return `Resumen:\n${describe(action.input, categories)}\n${overlapNote(action.input, events)}\n\n¿Querés agregar algo más o lo agendo así?`
  }
  const before = find(events, action.id)
  if (action.kind === 'update') {
    const series = before.recurrence.type !== 'none' ? ' (cambia toda la serie)' : ''
    return `Voy a modificar «${before.title}»${series}. Quedaría:\n${describe(action.input, categories)}\n${overlapNote(action.input, events, before.id)}\n\n¿Confirmás el cambio?`
  }
  const what =
    before.recurrence.type === 'none' ? `«${before.title}» del ${longDate(before.startDate)}`
    : action.scope === 'series' ? `TODA la serie «${before.title}»`
    : action.scope === 'week' ? `«${before.title}» en la semana del ${longDate(action.date)}`
    : `«${before.title}» solo el ${longDate(action.date)}`
  return `Voy a eliminar ${what}. ¿Confirmás?`
}

export const propose = (action: Action, role: UserRole) =>
  seal({ action, role, nonce: randomUUID(), expires: Date.now() + PENDING_SECONDS * 1000 } satisfies Pending)

/** `null` si no hay propuesta vigente para este rol. */
export function readPending(token: unknown, role: UserRole): Pending | null {
  const pending = unseal(token) as Pending | null
  return pending && pending.expires > Date.now() && pending.role === role ? pending : null
}

const YES = ['si', 'dale', 'ok', 'oka', 'okey', 'confirmo', 'confirmado', 'confirmar', 'agendalo', 'agendala', 'guardalo', 'hacelo', 'borralo', 'eliminalo', 'listo', 'perfecto', 'joya', 'de una']
const PHRASES = ['eso es todo', 'es todo', 'nada mas', 'esta bien', 'todo bien', 'asi esta', 'lo agendas', 'agendalo asi']
const FILLER = ['asi', 'por', 'favor', 'gracias', 'ya', 'nomas', 'no', 'esta', 'todo', 'bien', 'genial', 'va']

/** Solo respuestas que son una confirmación completa; ante la duda, no. */
export function isConfirmation(message: string) {
  let text = message.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim()
  // «no» solo se acepta como «no, ...» o «no, nada más».
  if (/\bno\b/.test(text) && !/^no\s*(,|nada mas)/.test(text)) return false
  if (text.includes('?')) return false
  text = text.replace(/[^a-z ]+/g, ' ')
  let strong = 0
  for (const phrase of [...PHRASES, ...YES]) {
    text = text.replace(new RegExp(`\\b${phrase}\\b`, 'g'), () => (strong++, ' '))
  }
  return strong > 0 && text.split(/\s+/).every((word) => !word || FILLER.includes(word))
}

export async function execute(pending: Pending, store: Store, request: Request): Promise<string> {
  const { action, role, nonce } = pending
  if (action.kind !== 'create' && role !== 'admin') throw new HttpError(401, 'unauthorized')
  // Cada propuesta se ejecuta una sola vez.
  if ((await store.hit(`confirm:${nonce}`, PENDING_SECONDS)) > 1) return 'Eso ya estaba confirmado.'
  if (action.kind !== 'delete' && !(await store.listCategories()).some((c) => c.id === action.input.categoryId)) {
    throw new HttpError(400, 'unknown_category')
  }
  if (action.kind === 'create') {
    const event = await createEvent(store, request, action.input, role)
    return `Listo, «${event.title}» ya quedó agendado.`
  }
  const before = (await store.listEvents()).find((e) => e.id === action.id)
  if (!before || version(before) !== action.version) return 'La actividad cambió mientras tanto. Pedímelo de nuevo.'
  if (action.kind === 'update') {
    await updateEvent(store, before, action.input)
    return `Listo, actualicé «${action.input.title}». Podés deshacerlo desde el historial.`
  }
  await removeEvent(store, before, action.scope, action.date)
  return `Listo, eliminé «${before.title}». Podés deshacerlo desde el historial.`
}
