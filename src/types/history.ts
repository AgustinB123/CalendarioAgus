import type { ISODate, ISODateTime } from './datetime.js'
import type { EventItem } from './event.js'
import type { UserRole } from './user.js'

/** Alcance de un borrado: una fecha, una semana o la actividad completa. */
export type DeleteScope = 'day' | 'week' | 'series'

interface HistoryLogBase {
  id: string
  eventId: string
  role: UserRole
  /** Nombre visible de quien hizo la acción. No es una prueba de identidad. */
  actor: string
  timestamp: ISODateTime
}

/** `before` y `after` son el estado del evento; `null` = no existía. */
export type HistoryLog = HistoryLogBase &
  (
    | { action: 'create'; before: null; after: EventItem }
    | { action: 'update'; before: EventItem; after: EventItem }
    /** Con `day` o `week` la actividad sigue existiendo y `dates` son las fechas excluidas. */
    | { action: 'delete'; scope: DeleteScope; dates: ISODate[]; before: EventItem; after: EventItem | null }
    /** `undoneLogId` es el registro que se revirtió. */
    | { action: 'undo'; undoneLogId: string; before: EventItem | null; after: EventItem | null }
  )
