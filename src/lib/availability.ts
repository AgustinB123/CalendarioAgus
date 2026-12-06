import type { EventItem, ISODate } from '../types'
import { now } from './dates'
import { DAY_END, DAY_START, freeSlots, getDay } from './scheduleEngine'

/** Huecos de un día; si es hoy, solo a partir de la hora actual. */
export function availability(events: EventItem[], date: ISODate, minLength = 15) {
  const current = now()
  if (date < current.date) return []
  const from = date === current.date ? Math.max(DAY_START, Math.ceil(current.minutes / 15) * 15) : DAY_START
  return freeSlots(getDay(events, date), from, DAY_END, minLength)
}
