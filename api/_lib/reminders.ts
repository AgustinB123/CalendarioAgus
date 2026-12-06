import { diffDays, longDate, range, toMinutes } from '../../src/lib/dates.js'
import { occursOn } from '../../src/lib/scheduleEngine.js'
import type { EventItem, ISODate, LocalTime } from '../../src/types/index.js'

/**
 * Cuánto atrás se busca un aviso cuya hora ya pasó. Es más que el intervalo del cron para
 * tolerar atrasos del programador; `sent_reminders` evita repetirlos.
 */
export const WINDOW_MINUTES = 10

export interface Due {
  event: EventItem
  date: ISODate
  startTime: LocalTime
  /** Clave de la ocurrencia: junto con el id de la actividad identifica un aviso. */
  occurrence: string
  minutesUntil: number
}

/**
 * Avisos cuya hora cae en la ventana actual. Solo actividades con hora de inicio:
 * las de todo el día no tienen un momento claro para avisar.
 * Avisan únicamente las creadas o aprobadas por Admin, para que un invitado no pueda
 * disparar mensajes al celular de Agustín.
 */
export function dueReminders(events: EventItem[], today: ISODate, minutes: number): Due[] {
  const nowIndex = minutes
  const due: Due[] = []
  for (const event of events) {
    const { reminder, schedule } = event
    if (!reminder?.enabled || schedule.allDay || reminder.channels.length === 0) continue
    if (event.createdByRole !== 'admin' && event.updatedByRole !== 'admin') continue
    // Un aviso con un día de anticipación se dispara el día anterior.
    const horizon = Math.ceil(reminder.minutesBefore / 1440) + 1
    for (const date of range(today, horizon + 1)) {
      if (!occursOn(event, date)) continue
      const start = diffDays(today, date) * 1440 + toMinutes(schedule.startTime)
      const at = start - reminder.minutesBefore
      if (at <= nowIndex && at > nowIndex - WINDOW_MINUTES && start > nowIndex - 5) {
        due.push({ event, date, startTime: schedule.startTime, occurrence: `${date}T${schedule.startTime}`, minutesUntil: start - nowIndex })
      }
    }
  }
  return due
}

function lead(minutes: number) {
  if (minutes <= 0) return 'ahora'
  if (minutes < 60) return `en ${minutes} min`
  if (minutes < 1440) return `en ${Math.round(minutes / 60)} h`
  return ''
}

export function reminderMessage({ event, date, startTime, minutesUntil }: Due, today: ISODate) {
  const day = date === today ? 'hoy' : diffDays(today, date) === 1 ? 'mañana' : longDate(date)
  const when = lead(minutesUntil)
  return [
    `⏰ ${event.title}`,
    `Empieza ${day} a las ${startTime}${when ? ` (${when})` : ''}`,
    event.location && `Lugar: ${event.location}`,
    event.description && `Notas: ${event.description.slice(0, 200)}`,
  ].filter(Boolean).join('\n')
}
