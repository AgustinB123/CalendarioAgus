import { describeReminder } from '../../data/reminderOptions'
import { formatDate, range, startOfWeek, toTime } from '../../lib/dates'
import { DAY_END, DAY_START, freeSlots, getDay, type Segment } from '../../lib/scheduleEngine'
import type { ISODate } from '../../types'
import { BellIcon } from '../reminders/ReminderBell'
import { DayDetail } from './DayDetail'
import { colorOf, isVisible, timeLabel, type AgendaContext } from './types'

interface WeekViewProps {
  selected: ISODate
  onSelect: (date: ISODate) => void
  ctx: AgendaContext
}

const HOUR_PX = 44

/** Final de una actividad del día anterior que termina de madrugada. Va arriba para no estirar la grilla. */
const isSpill = (s: Segment) => !s.allDay && s.date !== s.occurrenceDate && s.end <= DAY_START
const inGrid = (s: Segment) => !s.allDay && !isSpill(s)

/** Reparte en columnas los bloques que se pisan. */
function layout(segments: Segment[]) {
  const placed: { segment: Segment; lane: number; lanes: number }[] = []
  let cluster: typeof placed = []
  let laneEnds: number[] = []
  const close = () => {
    cluster.forEach((item) => (item.lanes = laneEnds.length))
    cluster = []
    laneEnds = []
  }
  for (const segment of segments) {
    if (cluster.length && segment.start >= Math.max(...laneEnds)) close()
    let lane = laneEnds.findIndex((end) => end <= segment.start)
    if (lane < 0) lane = laneEnds.length
    laneEnds[lane] = segment.end
    const item = { segment, lane, lanes: 1 }
    cluster.push(item)
    placed.push(item)
  }
  close()
  return placed
}

export function WeekView({ selected, onSelect, ctx }: WeekViewProps) {
  const days = range(startOfWeek(selected), 7).map((date) => {
    const segments = getDay(ctx.events, date)
    return { date, segments, visible: segments.filter((s) => isVisible(s, ctx.categoryId)) }
  })
  // La grilla se amplía si hay actividades fuera del horario 08–23.
  const timed = days.flatMap((d) => d.visible).filter(inGrid)
  const first = Math.floor(Math.min(DAY_START, ...timed.map((s) => s.start)) / 60) * 60
  const last = Math.ceil(Math.max(DAY_END, ...timed.map((s) => s.end)) / 60) * 60
  const top = (minutes: number) => ((minutes - first) / 60) * HOUR_PX
  const box = (start: number, end: number) => ({ top: top(start), height: Math.max(top(end) - top(start) - 2, 18) })

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-7 gap-1 md:grid-cols-[3rem_repeat(7,minmax(0,1fr))]">
        <span className="hidden md:block" />
        {days.map(({ date, visible }) => (
          <button key={date} type="button" aria-pressed={date === selected} onClick={() => onSelect(date)}
            className={`day min-h-14 ${date === selected ? 'day-selected' : ''}`}>
            <span className="text-xs text-zinc-400">{formatDate(date, { weekday: 'short' })}</span>
            <span className={`text-sm font-semibold ${date === ctx.today ? 'text-amber-300' : ''}`}>{Number(date.slice(8))}</span>
            <span className="flex h-1.5 gap-0.5 md:hidden">
              {[...new Set(visible.map((s) => s.event.categoryId))].slice(0, 4).map((id) => (
                <span key={id} className="size-1.5 rounded-full" style={{ backgroundColor: colorOf(ctx.categories, id) }} />
              ))}
            </span>
          </button>
        ))}
      </div>

      <div className="hidden grid-cols-[3rem_repeat(7,minmax(0,1fr))] gap-1 md:grid">
        <span className="text-xs text-zinc-500">Todo el día</span>
        {days.map(({ date, visible }) => (
          <div key={date} className="min-w-0 space-y-1">
            {visible.filter((s) => s.allDay || isSpill(s)).map((s) => (
              <button key={s.key} type="button" title={s.event.title} onClick={() => onSelect(date)}
                className="block w-full truncate rounded px-1 text-left text-xs"
                style={{ backgroundColor: `${colorOf(ctx.categories, s.event.categoryId)}55` }}>
                {isSpill(s) && `↳ hasta ${toTime(s.end)} · `}
                {s.event.title}
              </button>
            ))}
          </div>
        ))}

        <div className="relative" style={{ height: top(last) }}>
          {Array.from({ length: (last - first) / 60 }, (_, i) => first + i * 60).map((m) => (
            <span key={m} className="absolute text-xs text-zinc-500" style={{ top: top(m) }}>{toTime(m)}</span>
          ))}
        </div>
        {days.map(({ date, segments, visible }) => (
          <div key={date} className="relative min-w-0 rounded-lg bg-white/[0.02]" style={{ height: top(last) }}>
            {freeSlots(segments, DAY_START, DAY_END, 30).map((slot) => (
              <button key={slot.start} type="button" className="free absolute inset-x-0 overflow-hidden text-xs"
                style={box(slot.start, slot.end)}
                aria-label={`Agendar el ${date} de ${toTime(slot.start)} a ${toTime(slot.end)}`}
                onClick={() => ctx.onCreate({ date, startTime: toTime(slot.start), endTime: toTime(Math.min(slot.end, slot.start + 60)) })}>
                Libre
              </button>
            ))}
            {layout(visible.filter(inGrid)).map(({ segment: s, lane, lanes }) => (
              <button key={s.key} type="button" title={`${s.event.title} · ${timeLabel(s)}`} onClick={() => onSelect(date)}
                className={`absolute overflow-hidden rounded border-l-4 bg-zinc-800 px-1 text-left text-xs leading-tight hover:brightness-125 ${s.overlaps ? 'outline-1 outline-amber-400 outline-dashed' : ''}`}
                style={{
                  ...box(s.start, s.end),
                  left: `${(lane / lanes) * 100}%`,
                  width: `${100 / lanes}%`,
                  borderColor: colorOf(ctx.categories, s.event.categoryId),
                }}>
                {s.overlaps && <span aria-label="Superpuesta / Evaluando">⚠ </span>}
                {s.event.reminder?.enabled && <span title={`Recordatorio: ${describeReminder(s.event.reminder)}`}><BellIcon /> </span>}
                {s.event.title}
              </button>
            ))}
          </div>
        ))}
      </div>

      <DayDetail date={selected} ctx={ctx} />
    </div>
  )
}
