import { diffDays, longDate, range, toMinutes } from '../../src/lib/dates.js'
import { formatLead } from '../../src/lib/leadTime.js'
import { occursOn } from '../../src/lib/scheduleEngine.js'
import { normalizeReminder } from '../../src/lib/validation.js'
import type { EventItem, ISODate, LocalTime, ReminderChannel } from '../../src/types/index.js'

/**
 * Cuánto atrás se busca un aviso cuya hora ya pasó. Es más que el intervalo del cron para
 * tolerar atrasos del programador; `sent_reminders` evita repetirlos.
 */
export const WINDOW_MINUTES = 10

/** Aviso fijo: toda actividad de Admin con hora avisa por Telegram 1 minuto antes. No se configura. */
export const FIXED_LEAD = 1

export interface Due {
  event: EventItem
  date: ISODate
  startTime: LocalTime
  /** Clave de la ocurrencia: junto con el id y la anticipación identifica un aviso. */
  occurrence: string
  /** Anticipación de este aviso. */
  minutesBefore: number
  channels: ReminderChannel[]
}

/** Anticipaciones de una actividad con sus canales: el aviso fijo más los adicionales. */
export function leadsOf(event: EventItem): Map<number, ReminderChannel[]> {
  const leads = new Map<number, ReminderChannel[]>([[FIXED_LEAD, ['telegram']]])
  // Un dato guardado con el formato anterior (un solo número) no debe frenar a los demás avisos.
  const reminder = normalizeReminder(event.reminder)
  if (!reminder?.enabled) return leads
  for (const lead of reminder.minutesBefore) {
    // Si coincide con el aviso fijo, se suman los canales en lugar de duplicar el envío.
    leads.set(lead, [...new Set([...(leads.get(lead) ?? []), ...reminder.channels])])
  }
  return leads
}

/**
 * Avisos cuya hora cae en la ventana actual. Solo actividades con hora de inicio:
 * las de todo el día no tienen un momento claro para avisar.
 * Avisan únicamente las creadas o aprobadas por Admin, para que un invitado no pueda
 * disparar mensajes al celular de Agustín.
 */
export function dueReminders(events: EventItem[], today: ISODate, minutes: number): Due[] {
  const due: Due[] = []
  for (const event of events) {
    const { schedule } = event
    if (schedule.allDay) continue
    if (event.createdByRole !== 'admin' && event.updatedByRole !== 'admin') continue
    const leads = leadsOf(event)
    // Se mira hacia adelante lo necesario para el aviso más anticipado (1 día antes = mañana).
    const horizon = Math.ceil(Math.max(...leads.keys()) / 1440) + 1
    for (const date of range(today, horizon + 1)) {
      if (!occursOn(event, date)) continue
      const start = diffDays(today, date) * 1440 + toMinutes(schedule.startTime)
      for (const [lead, channels] of leads) {
        const at = start - lead
        if (at <= minutes && at > minutes - WINDOW_MINUTES && start > minutes - 5) {
          due.push({ event, date, startTime: schedule.startTime, occurrence: `${date}T${schedule.startTime}`, minutesBefore: lead, channels })
        }
      }
    }
  }
  return due
}

export function reminderMessage({ event, date, startTime, minutesBefore }: Due, today: ISODate) {
  const place = event.location && `Lugar: ${event.location}`
  if (minutesBefore === FIXED_LEAD) return [`⏰ ¡Empieza ahora! ${event.title} — ${startTime}`, place].filter(Boolean).join('\n')
  const day = date === today ? 'hoy' : diffDays(today, date) === 1 ? 'mañana' : longDate(date)
  return [
    `⏰ ${event.title}`,
    `Empieza ${day} a las ${startTime} (en ${formatLead(minutesBefore)})`,
    place,
    event.description && `Notas: ${event.description.slice(0, 200)}`,
  ].filter(Boolean).join('\n')
}
