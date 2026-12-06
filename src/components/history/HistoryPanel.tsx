import { useState } from 'react'
import { describeChange, formatTimestamp } from '../../lib/describeChange'
import { canUndo, hasLaterChanges, undoneIds } from '../../lib/history'
import type { Category, HistoryLog } from '../../types'
import { Sheet } from '../ui/Sheet'

interface HistoryPanelProps {
  history: HistoryLog[]
  categories: Category[]
  onUndo: (logId: string) => void
  onClose: () => void
}

const BADGES: Record<HistoryLog['action'], [string, string]> = {
  create: ['Alta · CREATE', 'border-emerald-400/60 bg-emerald-400/10 text-emerald-300'],
  update: ['Cambio · UPDATE', 'border-sky-400/60 bg-sky-400/10 text-sky-300'],
  delete: ['Baja · DELETE', 'border-red-400/60 bg-red-400/10 text-red-300'],
  undo: ['Deshacer · UNDO', 'border-yellow-300/60 bg-yellow-300/10 text-yellow-200'],
}

/** Solo se monta en modo Admin. */
export function HistoryPanel({ history, categories, onUndo, onClose }: HistoryPanelProps) {
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const undone = undoneIds(history)
  const newestFirst = [...history].reverse()
  const last = newestFirst.find((h) => canUndo(h, undone))

  function undo(id: string) {
    setConfirmId(null)
    onUndo(id)
  }

  return (
    <Sheet title="Historial de cambios" variant="drawer" onClose={onClose}
      footer={
        <button type="button" className="btn btn-gold w-full" disabled={!last} onClick={() => last && undo(last.id)}>
          {last ? `Deshacer último: ${(last.after ?? last.before)?.title.slice(0, 24)}` : 'No hay cambios para deshacer'}
        </button>
      }
    >
      {history.length === 0 && <p className="text-sm text-zinc-400">Todavía no hay cambios registrados.</p>}
      <ul className="space-y-2">
        {newestFirst.map((entry) => {
          const [label, style] = BADGES[entry.action]
          const needsConfirm = canUndo(entry, undone) && hasLaterChanges(history, entry)
          return (
            <li key={entry.id} className="rounded-lg border border-white/10 bg-white/5 p-3 text-sm">
              <span className={`rounded-full border px-2 text-xs ${style}`}>{label}</span>
              <p className="mt-1 font-medium wrap-break-word">{(entry.after ?? entry.before)?.title}</p>
              <p className="text-xs text-zinc-300 wrap-break-word">{describeChange(entry, categories)}</p>
              <p className="mt-1 text-xs text-zinc-500">{entry.actor} · {formatTimestamp(entry.timestamp)}</p>
              {undone.has(entry.id) && <p className="mt-1 text-xs text-yellow-200/80">Deshecho</p>}
              {canUndo(entry, undone) && confirmId !== entry.id && (
                <button type="button" className="btn btn-ghost mt-2" onClick={() => (needsConfirm ? setConfirmId(entry.id) : undo(entry.id))}>
                  Deshacer
                </button>
              )}
              {confirmId === entry.id && (
                <div role="alert" className="mt-2 space-y-2">
                  <p className="text-xs text-yellow-200">Esta actividad tuvo cambios posteriores que podrían perderse.</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="btn border-red-500 text-red-300" onClick={() => undo(entry.id)}>Deshacer igual</button>
                    <button type="button" className="btn btn-ghost" onClick={() => setConfirmId(null)}>Conservar</button>
                  </div>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </Sheet>
  )
}
