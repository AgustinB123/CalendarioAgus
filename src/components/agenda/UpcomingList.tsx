import { range } from '../../lib/dates'
import { DayDetail } from './DayDetail'
import type { AgendaContext } from './types'

export function UpcomingList({ ctx }: { ctx: AgendaContext }) {
  return (
    <div className="space-y-6">
      {range(ctx.today, 7).map((date) => <DayDetail key={date} date={date} ctx={ctx} />)}
    </div>
  )
}
