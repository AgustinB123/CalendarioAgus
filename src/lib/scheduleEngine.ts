import type { EventItem, ISODate } from '../types/index.js'
import { addDays, daysInMonth, diffDays, formatDuration, startOfWeek, toMinutes, toTime, weekdayOf } from './dates.js'

export const DAY_START = 8 * 60
export const DAY_END = 23 * 60

/** Tramo de una ocurrencia dentro de un día concreto. */
export interface Segment {
  key: string
  event: EventItem
  date: ISODate
  occurrenceDate: ISODate
  /** Minutos desde las 00:00. */
  start: number
  end: number
  allDay: boolean
  overlaps: boolean
}

export interface FreeSlot {
  start: number
  end: number
}

export function occursOn(event: EventItem, date: ISODate): boolean {
  const rule = event.recurrence
  const offset = diffDays(event.startDate, date)
  if (rule.type !== 'none' && rule.excludedDates?.includes(date)) return false
  if (rule.type === 'specificDates') return date === event.startDate || rule.dates.includes(date)
  if (offset < 0) return false
  if (rule.type === 'none') return offset === 0
  if (rule.until && date > rule.until) return false
  if (rule.type === 'dateRange') return true
  if (rule.type === 'daily') return offset % Math.max(1, rule.interval) === 0
  if (rule.type === 'monthly' || rule.type === 'yearly') {
    const months = (Number(date.slice(0, 4)) - Number(event.startDate.slice(0, 4))) * 12 + Number(date.slice(5, 7)) - Number(event.startDate.slice(5, 7))
    const step = Math.max(1, rule.interval) * (rule.type === 'yearly' ? 12 : 1)
    // Si el mes no tiene ese día, cae el último.
    return months % step === 0 && Number(date.slice(8)) === Math.min(Number(event.startDate.slice(8)), daysInMonth(date))
  }
  const weeks = diffDays(startOfWeek(event.startDate), startOfWeek(date)) / 7
  return rule.weekdays.includes(weekdayOf(date)) && weeks % Math.max(1, rule.interval) === 0
}

function segmentsOn(events: EventItem[], date: ISODate): Segment[] {
  const segments: Segment[] = []
  for (const event of events) {
    const { schedule } = event
    // Mira también ocurrencias de días anteriores que todavía no terminaron.
    for (let back = 0; back <= schedule.endDayOffset; back++) {
      const occurrenceDate = addDays(date, -back)
      if (!occursOn(event, occurrenceDate)) continue
      const start = schedule.allDay || back > 0 ? 0 : toMinutes(schedule.startTime)
      const end = schedule.allDay || back < schedule.endDayOffset ? 1440 : toMinutes(schedule.endTime)
      if (end <= start) continue
      segments.push({
        key: `${event.id}:${occurrenceDate}:${date}`,
        event, date, occurrenceDate, start, end,
        allDay: schedule.allDay,
        overlaps: false,
      })
    }
  }
  return segments.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start - b.start || a.end - b.end)
}

const intersects = (a: FreeSlot, b: FreeSlot) => a.start < b.end && b.start < a.end

/** Las actividades de todo el día son informativas: no generan choques ni ocupan horas. */
export function getDay(events: EventItem[], date: ISODate): Segment[] {
  const segments = segmentsOn(events, date)
  const timed = segments.filter((s) => !s.allDay)
  for (const segment of timed) {
    segment.overlaps = timed.some((other) => other !== segment && intersects(segment, other))
  }
  return segments
}

export function freeSlots(segments: Segment[], from = DAY_START, to = DAY_END, minLength = 15): FreeSlot[] {
  const slots: FreeSlot[] = []
  let cursor = from
  for (const { start, end } of segments.filter((s) => !s.allDay).sort((a, b) => a.start - b.start)) {
    if (Math.min(start, to) - cursor >= minLength) slots.push({ start: cursor, end: Math.min(start, to) })
    cursor = Math.max(cursor, end)
  }
  if (to - cursor >= minLength) slots.push({ start: cursor, end: to })
  return slots
}

export const describeSlot = ({ start, end }: FreeSlot) =>
  `Libre · ${toTime(start)}–${toTime(end)} (${formatDuration(end - start)})`

export interface Conflict {
  date: ISODate
  title: string
  start: number
  end: number
}

/** Choques de `candidate` con el resto durante `horizon` días desde su inicio. */
export function findConflicts(candidate: EventItem, events: EventItem[], horizon = 90): Conflict[] {
  const others = events.filter((e) => e.id !== candidate.id)
  const conflicts: Conflict[] = []
  const lastExplicit =
    candidate.recurrence.type === 'specificDates' ? [...candidate.recurrence.dates].sort().at(-1) : undefined
  const days = Math.max(horizon, lastExplicit ? diffDays(candidate.startDate, lastExplicit) : 0)
  for (let i = 0; i <= days + candidate.schedule.endDayOffset; i++) {
    const date = addDays(candidate.startDate, i)
    const mine = segmentsOn([candidate], date).filter((s) => !s.allDay)
    if (mine.length === 0) continue
    for (const other of segmentsOn(others, date)) {
      if (!other.allDay && mine.some((m) => intersects(m, other))) {
        conflicts.push({ date, title: other.event.title, start: other.start, end: other.end })
      }
    }
  }
  return conflicts
}
