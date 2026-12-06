import { longDate, range, startOfMonth, startOfWeek } from '../../lib/dates'
import { getDay } from '../../lib/scheduleEngine'
import type { ISODate } from '../../types'
import { DayDetail } from './DayDetail'
import { colorOf, isVisible, type AgendaContext } from './types'

interface MonthViewProps {
  selected: ISODate
  onSelect: (date: ISODate) => void
  ctx: AgendaContext
}

export function MonthView({ selected, onSelect, ctx }: MonthViewProps) {
  const month = selected.slice(0, 7)
  const dates = range(startOfWeek(startOfMonth(selected)), 42)
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-7 gap-1">
        {['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'].map((d) => <span key={d} className="text-center text-xs text-zinc-500">{d}</span>)}
        {dates.map((date) => {
          const visible = getDay(ctx.events, date).filter((s) => isVisible(s, ctx.categoryId))
          const overlap = visible.some((s) => s.overlaps)
          return (
            <button key={date} type="button" onClick={() => onSelect(date)} aria-pressed={date === selected}
              aria-label={`${longDate(date)}: ${visible.length} actividades${overlap ? ', con superposición' : ''}`}
              className={`day min-h-14 ${date === selected ? 'day-selected' : ''} ${date.startsWith(month) ? '' : 'opacity-35'}`}>
              <span className={`text-sm ${date === ctx.today ? 'font-bold text-amber-300' : ''}`}>{Number(date.slice(8))}</span>
              <span className="flex flex-wrap justify-center gap-0.5">
                {[...new Set(visible.map((s) => s.event.categoryId))].map((id) => (
                  <span key={id} className="size-1.5 rounded-full" style={{ backgroundColor: colorOf(ctx.categories, id) }} />
                ))}
              </span>
              <span className="h-4 text-xs text-amber-400">{overlap && '⚠'}</span>
            </button>
          )
        })}
      </div>
      <DayDetail date={selected} ctx={ctx} />
    </div>
  )
}
