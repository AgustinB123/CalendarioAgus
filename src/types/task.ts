import type { ISODate } from './datetime.js'
import type { UserRole } from './user.js'

/** Cosa por hacer: no tiene horario fijo y, como mucho, una fecha límite. */
export interface Task {
  id: string
  title: string
  notes?: string
  /** Fecha límite opcional ("antes del 18 de agosto"), sin hora. */
  dueDate?: ISODate
  completed: boolean
  /** Instante en que se marcó como hecha. */
  completedAt?: string
  createdBy: UserRole
  createdAt: string
}
