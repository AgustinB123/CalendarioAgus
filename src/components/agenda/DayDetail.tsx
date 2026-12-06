import { useState } from 'react'
import { longDate, toTime } from '../../lib/dates'
import { describeSlot, freeSlots, getDay, type Segment } from '../../lib/scheduleEngine'
import type { ISODate } from '../../types'
import { ReminderBell } from '../reminders/ReminderBell'
import { colorOf, isVisible, timeLabel, type AgendaContext } from './types'

export function OverlapBadge() {
  return <span className="rounded-full border border-amber-400/50 bg-amber-400/10 px-2 text-xs text-amber-300">Superpuesta / Evaluando</span>
}

function EventCard({ segment, ctx }: { segment: Segment; ctx: AgendaContext }) {
  const [confirming, setConfirming] = useState(false)
  const { event } = segment
  const repeats = event.recurrence.type !== 'none'
  return (
    <li className="rounded-lg border-l-4 bg-white/5 px-3 py-2" style={{ borderColor: colorOf(ctx.categories, event.categoryId) }}>
      <p className="text-sm font-medium wrap-break-word">{event.title}</p>
      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
        <span>{timeLabel(segment)}</span>
        <span>{ctx.categories.find((c) => c.id === event.categoryId)?.name}</span>
        {repeats && <span>↻ Se repite</span>}
        {segment.overlaps && <OverlapBadge />}
        {event.reminder?.enabled && <ReminderBell reminder={event.reminder} />}
      </div>
      {ctx.role === 'admin' && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className="btn btn-ghost" onClick={() => ctx.onEdit(event)}>Editar</button>
          <button type="button" className={`btn ${confirming ? 'border-red-500 text-red-300' : 'btn-ghost'}`}
            // Las repetidas abren su propio diálogo de alcance; las únicas se confirman acá.
            onClick={() => (repeats || confirming ? ctx.onDelete(event, segment.occurrenceDate) : setConfirming(true))}
            onBlur={() => setConfirming(false)}>
            {confirming ? '¿Confirmar?' : 'Eliminar'}
          </button>
        </div>
      )}
    </li>
  )
}

/** Actividades y espacios libres de un día, en orden cronológico. */
export function DayDetail({ date, ctx }: { date: ISODate; ctx: AgendaContext }) {
  const segments = getDay(ctx.events, date)
  const visible = segments.filter((s) => isVisible(s, ctx.categoryId))
  const items = [
    ...visible.map((segment) => ({ at: segment.allDay ? -1 : segment.start, segment, slot: null })),
    ...freeSlots(segments).map((slot) => ({ at: slot.start, segment: null, slot })),
  ].sort((a, b) => a.at - b.at)

  return (
    <section aria-label={longDate(date)}>
      <h3 className="mb-2 font-semibold first-letter:uppercase">{longDate(date)}{date === ctx.today && ' · Hoy'}</h3>
      {visible.length === 0 && <p className="mb-2 text-sm text-zinc-400">Sin actividades{ctx.categoryId && ' en esta categoría'}.</p>}
      <ul className="space-y-2">
        {items.map(({ segment, slot }) =>
          segment ? (
            <EventCard key={segment.key} segment={segment} ctx={ctx} />
          ) : (
            <li key={`free-${slot.start}`}>
              <button type="button" className="free w-full px-3 py-2 text-left text-sm"
                onClick={() => ctx.onCreate({ date, startTime: toTime(slot.start), endTime: toTime(Math.min(slot.end, slot.start + 60)) })}>
                {describeSlot(slot)}
              </button>
            </li>
          ),
        )}
      </ul>
    </section>
  )
}
