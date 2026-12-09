import type { ISODate, LocalTime, Weekday } from '../types/index.js'

const TIME_ZONE = 'America/Argentina/Buenos_Aires'
const DAY_MS = 86_400_000

// Las fechas sin hora se calculan en UTC para que la zona del navegador no las corra.
const toMs = (date: ISODate) => Date.parse(`${date}T00:00:00Z`)
const pad = (n: number) => String(n).padStart(2, '0')

function fromMs(ms: number): ISODate {
  const d = new Date(ms)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` as ISODate
}

export const addDays = (date: ISODate, days: number) => fromMs(toMs(date) + days * DAY_MS)
export const diffDays = (from: ISODate, to: ISODate) => Math.round((toMs(to) - toMs(from)) / DAY_MS)
export const weekdayOf = (date: ISODate) => new Date(toMs(date)).getUTCDay() as Weekday
/** Lunes de la semana de `date`. */
export const startOfWeek = (date: ISODate) => addDays(date, -((weekdayOf(date) + 6) % 7))
export const startOfMonth = (date: ISODate) => `${date.slice(0, 8)}01` as ISODate

export function addMonths(date: ISODate, months: number): ISODate {
  const d = new Date(toMs(startOfMonth(date)))
  d.setUTCMonth(d.getUTCMonth() + months)
  return fromMs(d.getTime())
}

export const daysInMonth = (date: ISODate) =>
  new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0)).getUTCDate()

/** Último día de un período de un mes que empieza en `date`. */
export function endOfMonthSpan(date: ISODate): ISODate {
  const next = addMonths(date, 1)
  const lastDay = diffDays(next, addMonths(date, 2))
  const day = Math.min(Number(date.slice(8)), lastDay + 1)
  return addDays(next, day - 2)
}

export const range = (from: ISODate, count: number) => Array.from({ length: count }, (_, i) => addDays(from, i))

export const toMinutes = (time: LocalTime) => {
  const [h = 0, m = 0] = time.split(':').map(Number)
  return h * 60 + m
}
export const toTime = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}` as LocalTime

/** Hora de fin a `duration` minutos de `start`. La medianoche exacta se expresa como `24:00`. */
export function addDuration(start: LocalTime, duration: number): LocalTime {
  const end = toMinutes(start) + duration
  return toTime(end > 1440 ? end - 1440 : end)
}

export function formatDuration(minutes: number) {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ')
}

export const formatDate = (date: ISODate, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('es-AR', { ...options, timeZone: 'UTC' }).format(toMs(date))

export const longDate = (date: ISODate) => formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })

/** Fecha y minutos actuales en Argentina. */
export function now(): { date: ISODate; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value]),
  )
  return {
    date: `${parts.year}-${parts.month}-${parts.day}` as ISODate,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  }
}
