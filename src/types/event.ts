import type { ISODate, ISODateTime, LocalTime } from './datetime'
import type { RecurrenceConfig } from './recurrence'
import type { UserRole } from './user'

/**
 * Horario de cada ocurrencia. `endDayOffset` son los días entre el inicio y el fin:
 * 0 = termina el mismo día, 1 = cruza la medianoche.
 */
export type EventSchedule =
  | { allDay: true; endDayOffset: number }
  | { allDay: false; startTime: LocalTime; endTime: LocalTime; endDayOffset: number }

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
  createdAt: ISODateTime
  createdByRole: UserRole
  updatedAt?: ISODateTime
  updatedByRole?: UserRole
}
