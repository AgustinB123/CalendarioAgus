import type { ISODateTime } from './datetime'
import type { EventItem } from './event'
import type { UserRole } from './user'

interface HistoryLogBase {
  id: string
  eventId: string
  role: UserRole
  /** Nombre visible de quien hizo la acción. No es una prueba de identidad. */
  actor: string
  timestamp: ISODateTime
}

/** Estado del evento antes y después de la acción; `null` = no existía. */
type Snapshots =
  | { before: null; after: EventItem }
  | { before: EventItem; after: EventItem }
  | { before: EventItem; after: null }

export type HistoryLog = HistoryLogBase &
  (
    | { action: 'create'; before: null; after: EventItem }
    | { action: 'update'; before: EventItem; after: EventItem }
    | { action: 'delete'; before: EventItem; after: null }
    /** `undoneLogId` es el registro que se revirtió. */
    | ({ action: 'undo'; role: 'admin'; undoneLogId: string } & Snapshots)
  )
