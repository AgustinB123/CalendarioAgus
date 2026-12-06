import { formatDate, longDate } from '../../lib/dates'
import { datesInScope } from '../../lib/history'
import type { DeleteScope, EventItem, ISODate } from '../../types'
import { Sheet } from '../ui/Sheet'

interface DeleteScopeSheetProps {
  event: EventItem
  /** Fecha de inicio de la ocurrencia elegida. */
  date: ISODate
  onDelete: (scope: DeleteScope) => void
  onClose: () => void
}

export function DeleteScopeSheet({ event, date, onDelete, onClose }: DeleteScopeSheetProps) {
  const week = datesInScope(event, date, 'week')
  const options: [DeleteScope, string, string][] = [
    ['day', 'Solo este día', longDate(date)],
    ['week', 'Todas las de esta semana', week.map((d) => formatDate(d, { weekday: 'short', day: 'numeric', month: 'numeric' })).join(' · ')],
    ['series', 'Toda la serie', 'Se elimina la actividad completa, pasada y futura.'],
  ]
  return (
    <Sheet title="Eliminar actividad repetida" onClose={onClose}
      footer={<button type="button" className="btn btn-ghost w-full" onClick={onClose}>Cancelar</button>}>
      <p className="mb-3 text-sm wrap-break-word">«{event.title}»</p>
      <div className="space-y-2">
        {options.map(([scope, title, detail]) => (
          <button key={scope} type="button" onClick={() => onDelete(scope)}
            className={`block w-full cursor-pointer rounded-xl border p-3 text-left transition ${scope === 'series' ? 'border-red-500/60 hover:bg-red-500/10' : 'border-amber-300/30 hover:bg-yellow-300/10'}`}>
            <span className={`block font-semibold ${scope === 'series' ? 'text-red-300' : 'text-yellow-200'}`}>{title}</span>
            <span className="block text-xs text-zinc-400">{detail}</span>
          </button>
        ))}
      </div>
    </Sheet>
  )
}
