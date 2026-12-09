import { MAX_LEAD_MINUTES, MAX_LEADS } from './leadTime.js'
import type { EventItem, EventSchedule, ISODate, LocalTime, RecurrenceConfig, Reminder, ReminderChannel, Weekday } from '../types/index.js'

/** Campos de una actividad que puede decidir quien la envía; el resto lo pone el servidor. */
export type EventInput = Omit<EventItem, 'id' | 'createdAt' | 'createdByRole' | 'updatedAt' | 'updatedByRole'>

type Raw = Record<string, unknown>
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max

export const isDate = (v: unknown): v is ISODate =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(v)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v)

const isStart = (v: unknown): v is LocalTime => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
const isEnd = (v: unknown): v is LocalTime => isStart(v) || v === '24:00'

const dates = (v: unknown, max: number): ISODate[] | null =>
  Array.isArray(v) && v.length <= max && v.every(isDate) ? [...new Set(v)].sort() : null

function text(v: unknown, max: number): string | null {
  return typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max ? v.trim() : null
}

function schedule(v: unknown): EventSchedule | null {
  if (!isObject(v) || !isInt(v.endDayOffset, 0, 366)) return null
  if (v.allDay === true) return { allDay: true, endDayOffset: v.endDayOffset }
  if (v.allDay !== false || !isStart(v.startTime) || !isEnd(v.endTime)) return null
  return { allDay: false, startTime: v.startTime, endTime: v.endTime, endDayOffset: v.endDayOffset }
}

function recurrence(v: unknown): RecurrenceConfig | null {
  if (!isObject(v)) return null
  if (v.type === 'none') return { type: 'none' }
  const excluded = v.excludedDates === undefined ? [] : dates(v.excludedDates, 1000)
  if (!excluded || (v.until !== undefined && !isDate(v.until))) return null
  const common = { ...(excluded.length && { excludedDates: excluded }) }
  const until = isDate(v.until) ? { until: v.until } : {}
  switch (v.type) {
    case 'daily':
      return isInt(v.interval, 1, 366) ? { type: 'daily', interval: v.interval, ...until, ...common } : null
    case 'monthly':
    case 'yearly':
      return isInt(v.interval, 1, 120) ? { type: v.type, interval: v.interval, ...until, ...common } : null
    case 'weekly': {
      if (!isInt(v.interval, 1, 366) || !Array.isArray(v.weekdays) || !v.weekdays.every((d) => isInt(d, 0, 6))) return null
      const [first, ...rest] = [...new Set(v.weekdays as Weekday[])]
      return first === undefined ? null : { type: 'weekly', interval: v.interval, weekdays: [first, ...rest], ...until, ...common }
    }
    case 'dateRange':
      return isDate(v.until) ? { type: 'dateRange', until: v.until, ...common } : null
    case 'specificDates': {
      const list = dates(v.dates, 200)
      return list ? { type: 'specificDates', dates: list, ...common } : null
    }
    default:
      return null
  }
}

/** Acepta la forma anterior (un solo número) y la nueva (lista). */
function leads(v: unknown): number[] | null {
  const list = Array.isArray(v) ? (v as unknown[]) : [v]
  if (list.length > MAX_LEADS || !list.every((n) => isInt(n, 0, MAX_LEAD_MINUTES))) return null
  return [...new Set(list as number[])].filter((n) => n > 0).sort((a, b) => a - b)
}

function reminder(v: unknown): Reminder | null {
  if (!isObject(v) || typeof v.enabled !== 'boolean') return null
  const before = leads(v.minutesBefore)
  const known: ReminderChannel[] = ['push', 'telegram', 'whatsapp']
  const channels = v.channels
  if (!before || !Array.isArray(channels) || !channels.every((c) => known.includes(c as ReminderChannel))) return null
  return { enabled: v.enabled, minutesBefore: before, channels: known.filter((c) => channels.includes(c)) }
}

/** Para datos ya guardados: convierte el formato anterior y descarta lo inválido. */
export const normalizeReminder = (v: unknown): Reminder | undefined => (v == null ? undefined : (reminder(v) ?? undefined))

/** Reconstruye la actividad campo por campo; descarta lo desconocido. `null` = inválida. */
export function parseEventInput(v: unknown): EventInput | null {
  if (!isObject(v)) return null
  const title = text(v.title, 80)
  const categoryId = text(v.categoryId, 100)
  const times = schedule(v.schedule)
  const rule = recurrence(v.recurrence)
  if (!title || !categoryId || !isDate(v.startDate) || !times || !rule || typeof v.allowOverlap !== 'boolean') return null
  const input: EventInput = { title, categoryId, startDate: v.startDate, schedule: times, recurrence: rule, allowOverlap: v.allowOverlap }
  for (const [key, max] of [['description', 500], ['location', 200]] as const) {
    if (v[key] === undefined || v[key] === '') continue
    const value = text(v[key], max)
    if (!value) return null
    input[key] = value
  }
  if (v.reminder !== undefined) {
    const parsed = reminder(v.reminder)
    if (!parsed) return null
    input.reminder = parsed
  }
  return input
}
