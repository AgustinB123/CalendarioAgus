import type { EventItem, ISODate, LocalTime, RecurrenceConfig, ReminderChannel, UserRole, Weekday } from '../types'
import { addDays, endOfMonthSpan, range, startOfWeek, toMinutes, weekdayOf } from './dates'

export type Repeat =
  | 'none' | 'tomorrow' | 'dateRange' | 'alternate' | 'weekdays' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'specificDates'

export type Duration = 'week' | 'twoWeeks' | 'month' | 'date' | 'forever'

export interface FormValues {
  title: string
  categoryId: string
  date: ISODate | ''
  allDay: boolean
  startTime: LocalTime | ''
  endTime: LocalTime | ''
  repeat: Repeat
  interval: number
  weekdays: Weekday[]
  duration: Duration
  /** Solo se usa con `duration: 'date'`. */
  until: ISODate | ''
  /** Anticipaciones adicionales en minutos. El aviso fijo de 1 minuto no se configura. */
  leads: number[]
  channels: ReminderChannel[]
  allowOverlap: boolean
}

export interface Draft {
  date: ISODate
  startTime?: LocalTime
  endTime?: LocalTime
  categoryId?: string
}

export function initialValues(event: EventItem | undefined, draft: Draft, categoryId: string): FormValues {
  if (!event) {
    return {
      title: '', categoryId: draft.categoryId ?? categoryId, date: draft.date, allDay: false,
      startTime: draft.startTime ?? '09:00', endTime: draft.endTime ?? '10:00',
      repeat: 'none', interval: 1, weekdays: [weekdayOf(draft.date)], duration: 'month', until: '', allowOverlap: false,
      leads: [], channels: ['telegram'],
    }
  }
  const { recurrence: rule, schedule } = event
  const startDay = weekdayOf(event.startDate)
  const isPlainWeekly = rule.type === 'weekly' && rule.weekdays.length === 1 && rule.weekdays[0] === startDay
  return {
    title: event.title,
    categoryId: event.categoryId,
    date: event.startDate,
    allDay: schedule.allDay,
    startTime: schedule.allDay ? '09:00' : schedule.startTime,
    endTime: schedule.allDay ? '10:00' : schedule.endTime,
    repeat: repeatOf(rule, event.startDate, isPlainWeekly),
    interval: rule.type === 'daily' || rule.type === 'weekly' || rule.type === 'monthly' || rule.type === 'yearly' ? rule.interval : 1,
    weekdays: rule.type === 'weekly' ? [...rule.weekdays] : [startDay],
    duration: rule.type === 'none' ? 'month' : 'until' in rule && rule.until ? 'date' : 'forever',
    until: 'until' in rule ? (rule.until ?? '') : '',
    leads: event.reminder?.enabled ? [...event.reminder.minutesBefore] : [],
    channels: event.reminder?.channels ?? ['telegram'],
    allowOverlap: event.allowOverlap,
  }
}

function repeatOf(rule: RecurrenceConfig, start: ISODate, isPlainWeekly: boolean): Repeat {
  if (rule.type === 'weekly') return isPlainWeekly ? 'weekly' : 'weekdays'
  if (rule.type === 'daily') return rule.interval === 2 ? 'alternate' : 'daily'
  if (rule.type === 'dateRange') return rule.until === addDays(start, 1) ? 'tomorrow' : 'dateRange'
  return rule.type
}

/** Indica si la repetición admite elegir cuánto dura. */
export const hasDuration = (repeat: Repeat) => !['none', 'tomorrow', 'specificDates'].includes(repeat)

/** Fecha final (inclusive) según la duración elegida; `undefined` = sin fin. */
export function untilOf(v: FormValues): ISODate | undefined {
  if (!v.date) return undefined
  switch (v.duration) {
    case 'week': return addDays(startOfWeek(v.date), 6)
    case 'twoWeeks': return addDays(v.date, 13)
    case 'month': return endOfMonthSpan(v.date)
    case 'date': return v.until || undefined
    case 'forever': return undefined
  }
}

/** Devuelve un mensaje de error o `null` si los datos son válidos. */
export function validate(v: FormValues): string | null {
  if (!v.title.trim()) return 'Escribí un título.'
  if (!v.date) return 'Elegí una fecha.'
  if (!v.allDay && (!v.startTime || !v.endTime)) return 'Completá las horas.'
  if (!v.allDay && v.startTime === v.endTime) return 'El inicio y el fin no pueden ser iguales.'
  if (v.repeat === 'weekdays' && v.weekdays.length === 0) return 'Elegí al menos un día de la semana.'
  if (hasDuration(v.repeat)) {
    if (v.duration === 'date' && !v.until) return 'Indicá hasta qué fecha.'
    if (v.repeat === 'dateRange' && v.duration === 'forever') return 'Elegí cuánto duran los días seguidos.'
    const until = untilOf(v)
    if (until && until < v.date) return 'La fecha final es anterior al inicio.'
    // Evita guardar una serie que no aparecería nunca.
    if (v.repeat === 'weekdays' && until) {
      const start = v.date
      if (!range(start, 7).some((d) => d <= until && v.weekdays.includes(weekdayOf(d)))) {
        return 'Ninguno de los días elegidos cae dentro de ese período.'
      }
    }
  }
  if (v.leads.length > 0 && v.channels.length === 0) return 'Elegí al menos un canal de aviso.'
  if (!Number.isInteger(v.interval) || v.interval < 1 || v.interval > 365) return 'El intervalo debe estar entre 1 y 365.'
  return null
}

function buildRecurrence(v: FormValues & { date: ISODate }, original?: EventItem): RecurrenceConfig {
  const previous = original?.recurrence
  const excludedDates = previous && previous.type !== 'none' ? previous.excludedDates : undefined
  const until = untilOf(v)
  switch (v.repeat) {
    case 'none':
      return { type: 'none' }
    case 'tomorrow':
      return { type: 'dateRange', until: addDays(v.date, 1), excludedDates }
    case 'alternate':
      return { type: 'daily', interval: 2, until, excludedDates }
    case 'daily':
      return { type: 'daily', interval: v.interval, until, excludedDates }
    case 'weekly':
    case 'weekdays': {
      const [first = weekdayOf(v.date), ...rest] = v.repeat === 'weekly' ? [weekdayOf(v.date)] : v.weekdays
      return { type: 'weekly', interval: v.interval, weekdays: [first, ...rest], until, excludedDates }
    }
    case 'monthly':
    case 'yearly':
      return { type: v.repeat, interval: v.interval, until, excludedDates }
    case 'dateRange':
      return { type: 'dateRange', until: until ?? v.date, excludedDates }
    case 'specificDates':
      return { type: 'specificDates', dates: previous?.type === 'specificDates' ? previous.dates : [], excludedDates }
  }
}

/** `values` debe haber pasado `validate`. */
export function toEvent(values: FormValues, role: UserRole, original?: EventItem): EventItem {
  const v = { ...values, date: values.date as ISODate }
  const startTime = v.startTime || '09:00'
  const endTime = v.endTime || '10:00'
  const previousOffset = original?.schedule.endDayOffset ?? 0
  const crosses = toMinutes(endTime) <= toMinutes(startTime) ? 1 : 0
  const timestamp = new Date().toISOString()
  return {
    ...original,
    // `crypto.randomUUID` no existe fuera de HTTPS/localhost.
    id: original?.id ?? `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    title: v.title.trim(),
    categoryId: v.categoryId,
    startDate: v.date,
    schedule: v.allDay
      ? { allDay: true, endDayOffset: previousOffset }
      : { allDay: false, startTime, endTime, endDayOffset: previousOffset > 1 ? previousOffset : crosses },
    recurrence: buildRecurrence(v, original),
    allowOverlap: v.allowOverlap,
    reminder: v.leads.length ? { enabled: true, minutesBefore: [...v.leads].sort((a, b) => a - b), channels: v.channels } : undefined,
    createdAt: original?.createdAt ?? timestamp,
    createdByRole: original?.createdByRole ?? role,
    ...(original && { updatedAt: timestamp, updatedByRole: role }),
  }
}
