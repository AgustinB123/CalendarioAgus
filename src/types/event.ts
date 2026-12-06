import type { ISODate, ISODateTime, LocalTime } from './datetime.js'
import type { RecurrenceConfig } from './recurrence.js'
import type { UserRole } from './user.js'

/**
 * Horario de cada ocurrencia. `endDayOffset` son los días entre el inicio y el fin:
 * 0 = termina el mismo día, 1 = cruza la medianoche.
 */
export type EventSchedule =
  | { allDay: true; endDayOffset: number }
  | { allDay: false; startTime: LocalTime; endTime: LocalTime; endDayOffset: number }

export type ReminderChannel = 'push' | 'telegram' | 'whatsapp'

export interface Reminder {
  enabled: boolean
  /**
   * Avisos adicionales, en minutos antes del inicio de cada ocurrencia (de menor a mayor).
   * Aparte de estos, toda actividad de Admin avisa por Telegram 1 minuto antes.
   */
  minutesBefore: number[]
  /** Canales de los avisos adicionales. */
  channels: ReminderChannel[]
}

export interface EventItem {
  id: string
  title: string
  description?: string
  location?: string
  categoryId: string
  /** Fecha de la primera ocurrencia. */
  startDate: ISODate
  schedule: EventSchedule
  recurrence: RecurrenceConfig
  /** `true` si la superposición es intencional (opción en evaluación o choque aceptado). */
  allowOverlap: boolean
  reminder?: Reminder
  createdAt: ISODateTime
  createdByRole: UserRole
  updatedAt?: ISODateTime
  updatedByRole?: UserRole
}
