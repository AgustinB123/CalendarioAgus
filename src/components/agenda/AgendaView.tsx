import { useState } from 'react'
import { addDays, addMonths, formatDate, startOfWeek } from '../../lib/dates'
import type { ISODate } from '../../types'
import { MonthView } from './MonthView'
import type { AgendaContext } from './types'
import { UpcomingList } from './UpcomingList'
import { WeekView } from './WeekView'

type View = 'week' | 'month' | 'list'
const VIEWS: [View, string][] = [['week', 'Semana'], ['month', 'Mes'], ['list', 'Próximos 7 días']]

export function AgendaView({ ctx }: { ctx: AgendaContext }) {
  const [view, setView] = useState<View>('week')
  const [selected, setSelected] = useState<ISODate>(ctx.today)

  const move = (step: 1 | -1) =>
    setSelected((date) => (view === 'month' ? addMonths(date, step) : addDays(date, step * 7)))

  const monday = startOfWeek(selected)
  const title =
    view === 'month'
      ? formatDate(selected, { month: 'long', year: 'numeric' })
      : `${formatDate(monday, { day: 'numeric', month: 'short' })} – ${formatDate(addDays(monday, 6), { day: 'numeric', month: 'short', year: 'numeric' })}`

  return (
    <section className="panel space-y-3" aria-label="Agenda">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Vista" className="flex flex-wrap gap-1">
          {VIEWS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}
              className={`btn ${view === id ? 'chip-on' : 'btn-ghost'}`}>
              {label}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-gold" onClick={() => ctx.onCreate({ date: view === 'list' ? ctx.today : selected })}>
          + Nueva actividad
        </button>
      </div>
      {view !== 'list' && (
        <div className="flex items-center justify-between gap-2">
          <button type="button" className="btn btn-ghost" aria-label="Anterior" onClick={() => move(-1)}>‹</button>
          <div className="flex flex-wrap items-center justify-center gap-2 text-center">
            <h2 className="font-semibold first-letter:uppercase">{title}</h2>
            <button type="button" className="btn btn-ghost" onClick={() => setSelected(ctx.today)}>Hoy</button>
          </div>
          <button type="button" className="btn btn-ghost" aria-label="Siguiente" onClick={() => move(1)}>›</button>
        </div>
      )}
      <div key={view} className="fade-in">
        {view === 'week' && <WeekView selected={selected} onSelect={setSelected} ctx={ctx} />}
        {view === 'month' && <MonthView selected={selected} onSelect={setSelected} ctx={ctx} />}
        {view === 'list' && <UpcomingList ctx={ctx} />}
      </div>
    </section>
  )
}
