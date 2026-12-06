import { randomUUID } from 'node:crypto'
import { diffDays, longDate, now, toMinutes, toTime, weekdayOf } from '../../src/lib/dates.js'
import { datesInScope } from '../../src/lib/history.js'
import { findConflicts, freeSlots, getDay } from '../../src/lib/scheduleEngine.js'
import { isDate, parseEventInput, type EventInput } from '../../src/lib/validation.js'
import type { Category, DeleteScope, EventItem, ISODate, UserRole } from '../../src/types/index.js'
import { commit, limitGuestCreations, prepareCreate, prepareRemove, prepareUpdate } from './agendaActions.js'
import { seal, unseal } from './auth.js'
import { HttpError } from './http.js'
import type { Change, Store } from './store.js'

type Args = Record<string, unknown>

export type Action =
  | { kind: 'create'; input: EventInput }
  | { kind: 'update'; id: string; version: string; input: EventInput }
  | { kind: 'delete'; id: string; version: string; scope: DeleteScope; date: ISODate }

interface Pending {
  actions: Action[]
  role: UserRole
  nonce: string
  expires: number
}

/** Error de datos que el modelo puede corregir o preguntar. */
export class Invalid extends Error {}

/** Tope de cambios por confirmación. */
export const MAX_BATCH = 8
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
  const rule = input?.recurrence
  if (input && rule?.type === 'weekly' && (args.date !== undefined || args.recurrence) && !rule.weekdays.includes(weekdayOf(input.startDate))) {
    throw new Invalid(`Con repetición semanal, "date" debe ser la primera ocurrencia real y caer en uno de los weekdays (${input.startDate} no cae).`)
  }
  if (!input) throw new Invalid('Datos incompletos o inválidos: revisá título (máx. 80), horas HH:mm, repetición y recordatorio.')
  return input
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

/** Un pedido de cambio tal como lo envía el modelo. */
export interface Call {
  name: string
  args: Args
}

export const WRITE_TOOLS = ['create_event', 'update_event', 'delete_event', 'create_events_batch', 'edit_events_batch']
export const ADMIN_ONLY = ['update_event', 'delete_event', 'edit_events_batch']

const list = (value: unknown, label: string): Args[] => {
  if (!Array.isArray(value) || value.length === 0 || !value.every((v) => typeof v === 'object' && v !== null)) {
    throw new Invalid(`"${label}" debe ser una lista con al menos un elemento.`)
  }
  return value as Args[]
}

function buildOne(tool: string, args: Args, events: EventItem[], categories: Category[]): Action {
  if (tool === 'create_event') return { kind: 'create', input: buildInput(args, categories) }
  const before = find(events, args.eventId)
  if (tool === 'update_event') return { kind: 'update', id: before.id, version: version(before), input: buildInput(args, categories, before) }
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

/** Estado de la agenda si se aplicara todo el lote, para detectar choques también entre sus partes. */
function projected(actions: Action[], events: EventItem[]) {
  const gone = new Set(actions.flatMap((a) => (a.kind === 'update' || (a.kind === 'delete' && a.scope === 'series') ? [a.id] : [])))
  const items = events.filter((e) => !gone.has(e.id))
  const own = actions.map((a, i): EventItem | null =>
    a.kind === 'delete' ? null : { ...a.input, id: a.kind === 'update' ? a.id : `nuevo-${i}`, createdAt: '', createdByRole: 'guest' })
  return { items: [...items, ...own.filter((e) => e !== null)], own }
}

function overlaps(actions: Action[], events: EventItem[]) {
  const { items, own } = projected(actions, events)
  const today = now().date
  return own.map((item) =>
    item ? findConflicts(item, items, Math.max(0, diffDays(item.startDate, today)) + 90).filter((c) => c.date >= today) : [],
  )
}

export function buildActions(calls: Call[], events: EventItem[], categories: Category[]): Action[] {
  let actions: Action[] = []
  for (const { name, args } of calls) {
    if (name === 'create_events_batch') {
      actions.push(...list(args.events, 'events').map((a) => buildOne('create_event', a, events, categories)))
    } else if (name === 'edit_events_batch') {
      actions.push(...list(args.changes, 'changes').map((c) => {
        if (c.action !== 'update' && c.action !== 'delete') throw new Invalid('Cada cambio necesita action "update" o "delete".')
        return buildOne(`${c.action}_event`, c, events, categories)
      }))
    } else actions.push(buildOne(name, args, events, categories))
  }
  if (actions.length > MAX_BATCH) throw new Invalid(`Máximo ${MAX_BATCH} cambios por confirmación: dividilo en partes.`)
  const ids = actions.flatMap((a) => (a.kind === 'create' ? [] : [a.id]))
  if (new Set(ids).size !== ids.length) throw new Invalid('Una misma actividad aparece más de una vez: combiná los cambios en uno solo.')
  // El choque se acepta explícitamente al confirmar el resumen, que lo muestra.
  const found = overlaps(actions, events)
  actions = actions.map((a, i) => (a.kind === 'delete' ? a : { ...a, input: { ...a.input, allowOverlap: a.input.allowOverlap || (found[i]?.length ?? 0) > 0 } }))
  return actions
}

function describe(input: EventInput, categories: Category[]) {
  const { schedule, recurrence: r, reminder } = input
  const when = schedule.allDay
    ? 'todo el día'
    : `${schedule.startTime} a ${schedule.endTime === '24:00' ? '00:00' : schedule.endTime}${schedule.endDayOffset ? ' (termina otro día)' : ''}`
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

function overlapNote(found: ReturnType<typeof findConflicts>) {
  if (!found.length) return 'Sin superposiciones.'
  // Una mención por actividad, con su primera fecha.
  const first = [...new Map(found.map((c) => [c.title, c] as const).reverse()).values()].sort((a, b) => a.date.localeCompare(b.date))
  const shown = first.slice(0, 3).map((c) => `${c.title} (${longDate(c.date)}, ${toTime(c.start)}-${toTime(c.end)})`)
  return `⚠ Se superpone con: ${shown.join('; ')}${first.length > 3 ? ' y más' : ''}${found.length > first.length ? ' (se repite en otras fechas)' : ''}.`
}

function line(action: Action, events: EventItem[], categories: Category[], found: ReturnType<typeof findConflicts>) {
  if (action.kind === 'create') return `Crear:\n${describe(action.input, categories)}\n${overlapNote(found)}`
  const before = find(events, action.id)
  if (action.kind === 'update') {
    const series = before.recurrence.type !== 'none' ? ' (cambia toda la serie)' : ''
    return `Modificar «${before.title}»${series}. Quedaría:\n${describe(action.input, categories)}\n${overlapNote(found)}`
  }
  const what =
    before.recurrence.type === 'none' ? `«${before.title}» del ${longDate(before.startDate)}`
    : action.scope === 'series' ? `TODA la serie «${before.title}»`
    : action.scope === 'week' ? `«${before.title}» en la semana del ${longDate(action.date)}`
    : `«${before.title}» solo el ${longDate(action.date)}`
  return `Eliminar ${what}.`
}

/** El resumen lo escribe el servidor: muestra exactamente lo que se va a ejecutar. */
export function summarize(actions: Action[], events: EventItem[], categories: Category[]) {
  const found = overlaps(actions, events)
  const lines = actions.map((a, i) => line(a, events, categories, found[i] ?? []))
  const onlyCreates = actions.every((a) => a.kind === 'create')
  if (actions.length === 1) {
    const ask = onlyCreates ? '¿Querés agregar algo más o lo agendo así?' : '¿Confirmás?'
    return `${onlyCreates ? 'Resumen:\n' : ''}${lines[0]!.replace(/^Crear:\n/, '')}\n\n${ask}`
  }
  const ask = onlyCreates ? '¿Querés ajustar algo o agendo todo esto?' : '¿Querés ajustar algo o confirmás todos los cambios?'
  return `Resumen de ${actions.length} cambios:\n\n${lines.map((l, i) => `${i + 1}) ${l}`).join('\n\n')}\n\n${ask}`
}

export const propose = (actions: Action[], role: UserRole) =>
  seal({ actions, role, nonce: randomUUID(), expires: Date.now() + PENDING_SECONDS * 1000 } satisfies Pending)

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
  const { actions, role, nonce } = pending
  if (actions.some((a) => a.kind !== 'create') && role !== 'admin') throw new HttpError(401, 'unauthorized')
  // Cada propuesta se ejecuta una sola vez.
  if ((await store.hit(`confirm:${nonce}`, PENDING_SECONDS)) > 1) return 'Eso ya estaba confirmado.'
  const [events, categories] = await Promise.all([store.listEvents(), store.listCategories()])
  const changes: Change[] = []
  let created = 0
  for (const action of actions) {
    if (action.kind === 'create') {
      if (!categories.some((c) => c.id === action.input.categoryId)) throw new HttpError(400, 'unknown_category')
      changes.push(prepareCreate(action.input, role))
      created++
      continue
    }
    const before = events.find((e) => e.id === action.id)
    if (!before || version(before) !== action.version) return 'Algo cambió mientras tanto y no apliqué nada. Pedímelo de nuevo.'
    if (action.kind === 'delete') changes.push(prepareRemove(before, action.scope, action.date))
    else {
      if (!categories.some((c) => c.id === action.input.categoryId)) throw new HttpError(400, 'unknown_category')
      const change = prepareUpdate(before, action.input)
      if (change) changes.push(change)
    }
  }
  if (role === 'guest') await limitGuestCreations(store, request, created)
  // Todo o nada: si algo falla, no se guarda ningún cambio.
  await commit(store, changes)
  if (actions.length === 1) {
    const [only] = actions
    if (only?.kind === 'create') return `Listo, «${only.input.title}» ya quedó agendado.`
  }
  const undo = actions.some((a) => a.kind !== 'create') ? ' Podés deshacerlo desde el historial.' : ''
  return created === actions.length
    ? `Listo, quedaron agendadas ${created} actividades.${undo}`
    : `Listo, apliqué ${actions.length} cambios.${undo}`
}
