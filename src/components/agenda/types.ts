import { toTime } from '../../lib/dates'
import type { BannerTheme } from '../../data/banners'
import type { Draft } from '../../lib/eventForm'
import type { Segment } from '../../lib/scheduleEngine'
import type { Category, EventItem, ISODate, UserRole } from '../../types'

/** Datos y acciones comunes a las vistas de la agenda. */
export interface AgendaContext {
  /** Todas las actividades: choques y huecos no dependen del filtro. */
  events: EventItem[]
  categories: Category[]
  categoryId: string | null
  role: UserRole
  today: ISODate
  theme: BannerTheme
  onCreate: (draft: Draft) => void
  onEdit: (event: EventItem) => void
  /** `date` es la fecha de inicio de la ocurrencia elegida. */
  onDelete: (event: EventItem, date: ISODate) => void
}

export const isVisible = (segment: Segment, categoryId: string | null) =>
  categoryId === null || segment.event.categoryId === categoryId

export const colorOf = (categories: Category[], id: string) => categories.find((c) => c.id === id)?.color ?? '#71717a'

export const timeLabel = (s: Segment) =>
  s.allDay ? 'Todo el día' : `${toTime(s.start)}–${toTime(s.end)}`
