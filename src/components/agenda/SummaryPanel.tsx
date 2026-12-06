import { availability } from '../../lib/availability'
import { addDays, longDate, now, range, toTime } from '../../lib/dates'
import { describeSlot, getDay } from '../../lib/scheduleEngine'
import { ThemeBanner } from '../ambience/ThemeBanner'
import { ReminderBell } from '../reminders/ReminderBell'
import { OverlapBadge } from './DayDetail'
import { colorOf, isVisible, timeLabel, type AgendaContext } from './types'

export function SummaryPanel({ ctx }: { ctx: AgendaContext }) {
  const minutes = now().minutes
  const visibleOn = (date: typeof ctx.today) => getDay(ctx.events, date).filter((s) => isVisible(s, ctx.categoryId))
  const today = visibleOn(ctx.today).filter((s) => s.end > minutes)
  const all = range(addDays(ctx.today, 1), 7).flatMap(visibleOn)
  const upcoming = all.slice(0, 8)
  const slots = availability(ctx.events, ctx.today, 30)

  const item = (s: (typeof today)[number], withDate: boolean) => (
    <li key={s.key} className="border-l-4 pl-2" style={{ borderColor: colorOf(ctx.categories, s.event.categoryId) }}>
      <p className="text-sm wrap-break-word">{s.event.title}</p>
      <p className="text-xs text-zinc-400">{withDate && `${longDate(s.date)} · `}{timeLabel(s)}{s.event.recurrence.type !== 'none' && ' · ↻'}</p>
      {s.event.reminder?.enabled && <p className="text-xs"><ReminderBell reminder={s.event.reminder} /></p>}
      {s.overlaps && <OverlapBadge />}
    </li>
  )

  return (
    <div className="space-y-4">
      <ThemeBanner theme={ctx.theme} />
      <section>
        <h3 className="mb-2 font-semibold">Hoy</h3>
        {today.length ? <ul className="space-y-2">{today.map((s) => item(s, false))}</ul> : <p className="text-sm text-zinc-400">No queda nada para hoy.</p>}
      </section>
      <section>
        <h3 className="mb-2 font-semibold">Espacios libres de hoy</h3>
        {slots.length ? (
          <ul className="space-y-1">
            {slots.map((slot) => (
              <li key={slot.start}>
                <button type="button" className="free w-full px-2 py-2 text-left text-sm"
                  onClick={() => ctx.onCreate({ date: ctx.today, startTime: toTime(slot.start), endTime: toTime(Math.min(slot.end, slot.start + 60)) })}>
                  {describeSlot(slot)}
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-zinc-400">No quedan huecos hasta las 23:00.</p>}
      </section>
      <section>
        <h3 className="mb-2 font-semibold">Próximos 7 días</h3>
        {upcoming.length ? <ul className="space-y-2">{upcoming.map((s) => item(s, true))}</ul> : <p className="text-sm text-zinc-400">Sin actividades próximas.</p>}
        {all.length > upcoming.length && <p className="mt-2 text-xs text-zinc-400">y {all.length - upcoming.length} más en la vista «Próximos 7 días».</p>}
      </section>
    </div>
  )
}
