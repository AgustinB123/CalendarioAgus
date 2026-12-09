import { randomUUID } from 'node:crypto'
import { diffDays, longDate, now, toTime, weekdayOf } from '../../src/lib/dates.js'
import { describeLeads, MAX_LEADS, toMinutes as leadMinutes } from '../../src/lib/leadTime.js'
import { datesInScope } from '../../src/lib/history.js'
import { findConflicts, freeSlots, getDay } from '../../src/lib/scheduleEngine.js'
import { MAX_CATEGORIES, nameError, normalize, PALETTE } from '../../src/lib/categories.js'
import { parseTaskInput, type TaskInput } from '../../src/lib/tasks.js'
import { isDate, parseEventInput, type EventInput } from '../../src/lib/validation.js'
import type { Category, DeleteScope, EventItem, ISODate, LocalTime, Reminder, ReminderChannel, Task, UserRole } from '../../src/types/index.js'
import { commit, limitGuestCreations, prepareCreate, prepareRemove, prepareUpdate } from './agendaActions.js'
import { seal, unseal } from './auth.js'
import { HttpError } from './http.js'
import { limitGuestTasks, newTask } from './taskActions.js'
import type { Change, Store } from './store.js'

type Args = Record<string, unknown>

export type Action =
  | { kind: 'category'; category: Category }
  | { kind: 'create'; input: EventInput }
  | { kind: 'update'; id: string; version: string; input: EventInput }
  | { kind: 'delete'; id: string; version: string; scope: DeleteScope; date: ISODate }
  /** Tarea pendiente (sin horario fijo): va a la tabla `tasks`, no al calendario. */
  | { kind: 'task'; input: TaskInput }
  | { kind: 'complete'; id: string; title: string; completed: boolean }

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

const squash = (text: string) => normalize(text).replace(/[^a-z0-9]/g, '')

/** Distancia de edición; dos letras cambiadas de lugar cuentan como un solo error. */
function distance(a: string, b: string) {
  const rows: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) rows[0]![j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let best = Math.min(rows[i - 1]![j]! + 1, rows[i]![j - 1]! + 1, rows[i - 1]![j - 1]! + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) best = Math.min(best, rows[i - 2]![j - 2]! + 1)
      rows[i]![j] = best
    }
  }
  return rows[a.length]![b.length]!
}

/** Categoría con el mismo nombre o un nombre casi igual (errores de tipeo). `undefined` si no hay una sola. */
function closeMatch(value: string, known: Category[]): Category | undefined {
  const exact = known.find((c) => c.id === value || normalize(c.name) === normalize(value))
  if (exact) return exact
  const key = squash(value)
  if (!key) return undefined
  // Se compara también con el identificador interno, por si el modelo o la persona lo repiten.
  const scored = known
    .map((c) => ({ c, d: Math.min(distance(key, squash(c.name)), distance(key, squash(c.id))), tolerance: Math.max(1, Math.floor(squash(c.name).length / 4)) }))
    .filter((s) => s.d <= s.tolerance)
    .sort((x, y) => x.d - y.d)
  return scored[0] && scored[0].d !== scored[1]?.d ? scored[0].c : undefined
}

function resolveCategory(value: unknown, known: Category[]): Category {
  const options = known.map((c) => c.name).join(', ')
  if (typeof value !== 'string' || !value.trim()) throw new Invalid(`Falta la categoría. Opciones: ${options}.`)
  const found = closeMatch(value, known)
  if (!found) throw new Invalid(`No existe la categoría «${value.slice(0, 40)}». Opciones: ${options}.`)
  return found
}

const freeColor = (known: Category[]) =>
  PALETTE.find(([color]) => !known.some((c) => c.color.toLowerCase() === color))?.[0] ?? PALETTE[known.length % PALETTE.length]![0]

function buildCategory(args: Args, known: Category[]): Action {
  const name = typeof args.name === 'string' ? args.name.trim() : ''
  const problem = nameError(name, known)
  if (problem) throw new Invalid(problem)
  const similar = closeMatch(name, known)
  if (similar) throw new Invalid(`Ya existe «${similar.name}», muy parecida: ¿querés usar esa?`)
  return { kind: 'category', category: { id: `cat-${randomUUID()}`, name, color: freeColor(known) } }
}

function find(events: EventItem[], id: unknown) {
  const event = events.find((e) => e.id === id)
  if (!event) throw new Invalid('No existe una actividad con ese eventId.')
  return event
}

const CHANNEL_NAMES: Record<ReminderChannel, string> = { push: 'Push', telegram: 'Telegram', whatsapp: 'WhatsApp' }

/**
 * Avisos adicionales que pide el modelo: `{ before: [{ amount: 2, unit: 'days' }], channels }`.
 * Reemplazan a los anteriores; una lista vacía los quita. El aviso fijo de 1 minuto no se toca.
 */
function reminderFrom(value: unknown, base?: Reminder): Reminder | undefined {
  if (value === undefined) return base
  if (value === null) return undefined
  if (typeof value !== 'object' || !Array.isArray((value as Args).before)) throw new Invalid('El recordatorio necesita "before": una lista de { amount, unit } con unit minutes, hours o days.')
  const { before, channels } = value as { before: unknown[]; channels?: unknown }
  if (before.length > MAX_LEADS) throw new Invalid(`Máximo ${MAX_LEADS} recordatorios adicionales.`)
  const minutes = before.map((b) => {
    const { amount, unit } = (b ?? {}) as Args
    const total = leadMinutes(amount, unit)
    if (total === null) throw new Invalid('Cada aviso necesita una cantidad entera mayor a 0 y unit minutes, hours o days (máximo 30 días).')
    return total
  })
  if (!minutes.length) return undefined
  const chosen = Array.isArray(channels) && channels.length ? channels : (base?.channels ?? ['telegram'])
  return { enabled: true, minutesBefore: [...new Set(minutes)].sort((a, b) => a - b), channels: chosen as ReminderChannel[] }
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

  const wanted = args.category ?? args.categoryId
  const categoryId = wanted === undefined && base && categories.some((c) => c.id === base.categoryId)
    ? base.categoryId
    : resolveCategory(wanted, categories).id
  const input = parseEventInput({
    title: args.title ?? base?.title,
    categoryId,
    startDate: date,
    schedule,
    recurrence: args.recurrence ? { interval: 1, ...(args.recurrence as Args) } : (base?.recurrence ?? { type: 'none' }),
    allowOverlap: base?.allowOverlap ?? false,
    location: args.location ?? base?.location,
    description: args.notes ?? base?.description,
    reminder: reminderFrom(args.reminder, base?.reminder),
  })
  const rule = input?.recurrence
  if (input && rule?.type === 'weekly' && (args.date !== undefined || args.recurrence) && !rule.weekdays.includes(weekdayOf(input.startDate))) {
    throw new Invalid(`Con repetición semanal, "date" debe ser la primera ocurrencia real y caer en uno de los weekdays (${input.startDate} no cae).`)
  }
  if (!input) throw new Invalid('Datos incompletos o inválidos: revisá título (máx. 80), horas HH:mm, repetición y recordatorio.')
  return input
}

/**
 * Disponibilidad de un horario puntual, a cualquier hora del día. Solo hay conflicto si otra
 * actividad realmente se superpone; los huecos de 08:00 a 23:00 son apenas una sugerencia.
 */
export function checkAvailability(args: Args, events: EventItem[]) {
  const { date, startTime, endTime } = args
  if (!isDate(date)) throw new Invalid('Falta la fecha en formato YYYY-MM-DD.')
  const today = now()
  const segments = getDay(events, date)
  const suggested = freeSlots(segments).map((f) => `${toTime(f.start)}-${toTime(f.end)}`)
  const base = { fecha: date, yaPaso: date < today.date, ...(date === today.date && { horaActual: toTime(today.minutes) }) }
  const time = /^([01]\d|2[0-3]):[0-5]\d$/
  if (typeof startTime !== 'string' || typeof endTime !== 'string' || !time.test(startTime) || !(time.test(endTime) || endTime === '24:00')) {
    return {
      ...base,
      actividades: segments.map((s) => ({ titulo: s.event.title, horario: s.allDay ? 'todo el día' : `${toTime(s.start)}-${toTime(s.end)}` })),
      huecosSugeridos: suggested,
    }
  }
  const end = (endTime === '00:00' ? '24:00' : endTime) as LocalTime
  if (end === startTime) throw new Invalid('El inicio y el fin no pueden ser iguales.')
  const probe: EventItem = {
    id: 'consulta', title: '', categoryId: '', startDate: date,
    schedule: { allDay: false, startTime: startTime as LocalTime, endTime: end, endDayOffset: end < startTime ? 1 : 0 },
    recurrence: { type: 'none' }, allowOverlap: false, createdAt: '', createdByRole: 'guest',
  }
  const clashes = findConflicts(probe, events, 0)
  return {
    ...base,
    horario: `${startTime}-${endTime}`,
    disponible: clashes.length === 0,
    choca: clashes.map((c) => ({ titulo: c.title, fecha: c.date, horario: `${toTime(c.start)}-${toTime(c.end)}` })),
    huecosSugeridos: suggested,
  }
}

/** Un pedido de cambio tal como lo envía el modelo. */
export interface Call {
  name: string
  args: Args
}

export const WRITE_TOOLS = ['create_event', 'update_event', 'delete_event', 'create_events_batch', 'edit_events_batch', 'create_category', 'create_task', 'complete_task']
export const ADMIN_ONLY = ['update_event', 'delete_event', 'edit_events_batch', 'create_category']

const list = (value: unknown, label: string): Args[] => {
  if (!Array.isArray(value) || value.length === 0 || !value.every((v) => typeof v === 'object' && v !== null)) {
    throw new Invalid(`"${label}" debe ser una lista con al menos un elemento.`)
  }
  return value as Args[]
}

function buildTask(args: Args): Action {
  const input = parseTaskInput({ title: args.title, notes: args.notes, dueDate: args.dueDate })
  if (!input) throw new Invalid('Tarea inválida: el título es obligatorio (máx. 100) y dueDate, si hay, va en formato YYYY-MM-DD.')
  if (input.dueDate && input.dueDate < now().date) throw new Invalid(`La fecha límite ${input.dueDate} ya pasó; hoy es ${now().date}.`)
  return { kind: 'task', input }
}

function buildComplete(args: Args, tasks: Task[]): Action {
  const task = tasks.find((t) => t.id === args.taskId)
  if (!task) throw new Invalid('No existe una tarea con ese taskId. Usá uno de la lista de TAREAS.')
  const completed = args.completed !== false
  if (task.completed === completed) throw new Invalid(`«${task.title}» ya estaba ${completed ? 'hecha' : 'pendiente'}.`)
  return { kind: 'complete', id: task.id, title: task.title, completed }
}

function buildOne(tool: string, args: Args, events: EventItem[], categories: Category[]): Action {
  if (tool === 'create_category') return buildCategory(args, categories)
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
    a.kind === 'delete' || a.kind === 'category' || a.kind === 'task' || a.kind === 'complete' ? null : { ...a.input, id: a.kind === 'update' ? a.id : `nuevo-${i}`, createdAt: '', createdByRole: 'guest' })
  return { items: [...items, ...own.filter((e) => e !== null)], own }
}

function overlaps(actions: Action[], events: EventItem[]) {
  const { items, own } = projected(actions, events)
  const today = now().date
  return own.map((item) =>
    item ? findConflicts(item, items, Math.max(0, diffDays(item.startDate, today)) + 90).filter((c) => c.date >= today) : [],
  )
}

export function buildActions(calls: Call[], events: EventItem[], existing: Category[], tasks: Task[]): Action[] {
  let actions: Action[] = []
  // Las categorías nuevas se arman primero: las actividades de este mismo pedido pueden usarlas.
  const categories = [...existing]
  for (const { args } of calls.filter((c) => c.name === 'create_category')) {
    const action = buildCategory(args, categories)
    if (action.kind === 'category') categories.push(action.category)
    actions.push(action)
  }
  for (const { name, args } of calls.filter((c) => c.name !== 'create_category')) {
    if (name === 'create_task') actions.push(buildTask(args))
    else if (name === 'complete_task') actions.push(buildComplete(args, tasks))
    else if (name === 'create_events_batch') {
      actions.push(...list(args.events, 'events').map((a) => buildOne('create_event', a, events, categories)))
    } else if (name === 'edit_events_batch') {
      actions.push(...list(args.changes, 'changes').map((c) => {
        if (c.action !== 'update' && c.action !== 'delete') throw new Invalid('Cada cambio necesita action "update" o "delete".')
        return buildOne(`${c.action}_event`, c, events, categories)
      }))
    } else actions.push(buildOne(name, args, events, categories))
  }
  if (actions.length > MAX_BATCH) throw new Invalid(`Máximo ${MAX_BATCH} cambios por confirmación: dividilo en partes.`)
  const ids = actions.flatMap((a) => (a.kind === 'update' || a.kind === 'delete' ? [a.id] : []))
  if (new Set(ids).size !== ids.length) throw new Invalid('Una misma actividad aparece más de una vez: combiná los cambios en uno solo.')
  // El choque se acepta explícitamente al confirmar el resumen, que lo muestra.
  const found = overlaps(actions, events)
  actions = actions.map((a, i) => (a.kind !== 'create' && a.kind !== 'update' ? a : { ...a, input: { ...a.input, allowOverlap: a.input.allowOverlap || (found[i]?.length ?? 0) > 0 } }))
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
    : r.type === 'monthly' ? `el día ${input.startDate.slice(8).replace(/^0/, '')} de cada ${r.interval === 1 ? 'mes' : `${r.interval} meses`}${until}`
    : r.type === 'yearly' ? `cada ${r.interval === 1 ? 'año' : `${r.interval} años`} el ${longDate(input.startDate)}${until}`
    : r.type === 'dateRange' ? `todos los días${until}`
    : r.type === 'specificDates' ? `también ${r.dates.map(longDate).join(', ')}`
    : ''
  return [
    `• ${input.title} (${categories.find((c) => c.id === input.categoryId)?.name})`,
    `• ${longDate(input.startDate)} ${input.startDate.slice(0, 4)}, ${when}`,
    repeat && `• Repite: ${repeat}`,
    input.location && `• Lugar: ${input.location}`,
    input.description && `• Notas: ${input.description}`,
    reminder?.enabled && reminder.minutesBefore.length > 0 && `• Avisos: ${describeLeads(reminder.minutesBefore)} antes (${reminder.channels.map((c) => CHANNEL_NAMES[c]).join(', ')})`,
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
  if (action.kind === 'category') return `Crear la categoría «${action.category.name}» (con un color nuevo).`
  if (action.kind === 'task') {
    const { title, dueDate, notes } = action.input
    return ['Agregar a tareas pendientes (sin horario fijo):', `• ${title}`, dueDate && `• Fecha límite: antes del ${longDate(dueDate)}`, notes && `• Notas: ${notes}`].filter(Boolean).join('\n')
  }
  if (action.kind === 'complete') return action.completed ? `Marcar como hecha la tarea «${action.title}».` : `Volver a poner como pendiente la tarea «${action.title}».`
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
export function summarize(actions: Action[], events: EventItem[], existing: Category[]) {
  const categories = [...existing, ...actions.flatMap((a) => (a.kind === 'category' ? [a.category] : []))]
  const found = overlaps(actions, events)
  const lines = actions.map((a, i) => line(a, events, categories, found[i] ?? []))
  const onlyCreates = actions.every((a) => a.kind === 'create' || a.kind === 'category')
  if (actions.length === 1 && (actions[0]!.kind === 'category' || actions[0]!.kind === 'task' || actions[0]!.kind === 'complete')) return `${lines[0]}\n\n¿Confirmás?`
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
  if (actions.some((a) => a.kind !== 'create' && a.kind !== 'task' && a.kind !== 'complete') && role !== 'admin') throw new HttpError(401, 'unauthorized')
  // Cada propuesta se ejecuta una sola vez.
  if ((await store.hit(`confirm:${nonce}`, PENDING_SECONDS)) > 1) return 'Eso ya estaba confirmado.'
  const [events, existing] = await Promise.all([store.listEvents(), store.listCategories()])
  const newCategories = actions.flatMap((a) => (a.kind === 'category' ? [a.category] : []))
  // Se vuelve a validar: otra persona pudo crear una igual desde que se mostró el resumen.
  const categories = [...existing]
  for (const category of newCategories) {
    if (nameError(category.name, categories) || categories.length >= MAX_CATEGORIES) return 'Esa categoría ya existe o no se puede crear. Pedímelo de nuevo.'
    categories.push(category)
  }
  const changes: Change[] = []
  let created = 0
  for (const action of actions) {
    if (action.kind === 'category' || action.kind === 'task' || action.kind === 'complete') continue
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
  const newTasks = actions.flatMap((a) => (a.kind === 'task' ? [newTask(a.input, role)] : []))
  if (role === 'guest') {
    await limitGuestCreations(store, request, created)
    await limitGuestTasks(store, request, newTasks.length)
  }
  // La categoría va primero porque las actividades dependen de ella.
  for (const category of newCategories) await store.insertCategory(category)
  // Las actividades se guardan todo o nada: si algo falla, no se guarda ningún cambio.
  await commit(store, changes)
  const taskNote = await applyTasks(actions, newTasks, store)
  const rest = actions.filter((a) => a.kind !== 'category' && a.kind !== 'task' && a.kind !== 'complete')
  if (!rest.length && !newCategories.length) return taskNote ? `Listo. ${taskNote}` : 'No hubo cambios.'
  const undo = rest.some((a) => a.kind !== 'create') ? ' Podés deshacerlo desde el historial.' : ''
  const only = rest.length === 1 ? rest[0] : undefined
  const done =
    only?.kind === 'create' ? `«${only.input.title}» ya quedó agendado.`
    : created === rest.length ? `quedaron agendadas ${created} actividades.${undo}`
    : `apliqué ${rest.length} ${rest.length === 1 ? 'cambio' : 'cambios'}.${undo}`
  if (!newCategories.length) return `Listo, ${done}${taskNote ? `\n${taskNote}` : ''}`
  const head = `Creé ${newCategories.length === 1 ? 'la categoría' : 'las categorías'} ${newCategories.map((c) => `«${c.name}»`).join(', ')}.`
  return rest.length ? `Listo. ${head} ${done[0]!.toUpperCase()}${done.slice(1)}${taskNote ? `\n${taskNote}` : ''}` : `Listo. ${head}${taskNote ? `\n${taskNote}` : ''}`
}

/** Guarda las tareas nuevas y marca las completadas. Devuelve el texto para la persona. */
async function applyTasks(actions: Action[], created: Task[], store: Store): Promise<string> {
  const notes: string[] = []
  for (const task of created) await store.insertTask(task)
  if (created.length) notes.push(created.length === 1 ? `«${created[0]!.title}» quedó en tus tareas pendientes.` : `Agregué ${created.length} tareas pendientes.`)
  for (const action of actions) {
    if (action.kind !== 'complete') continue
    const task = await store.setTaskCompleted(action.id, action.completed)
    notes.push(!task ? `No encontré la tarea «${action.title}»: puede que ya la hayan borrado.` : action.completed ? `«${action.title}» quedó marcada como hecha.` : `«${action.title}» volvió a estar pendiente.`)
  }
  return notes.join(' ')
}

/** Propuesta pendiente con nombres visibles, para el prompt del modelo. */
export function pendingForPrompt(actions: Action[], categories: Category[]) {
  return JSON.stringify(
    actions.map((a) => {
      if (a.kind === 'category' || a.kind === 'delete' || a.kind === 'task' || a.kind === 'complete') return a
      const { categoryId, ...input } = a.input
      return { ...a, input: { ...input, categoria: categories.find((c) => c.id === categoryId)?.name ?? newName(actions, categoryId) } }
    }),
  )
}

function newName(actions: Action[], id: string) {
  for (const a of actions) if (a.kind === 'category' && a.category.id === id) return a.category.name
  return undefined
}
