import { useState } from 'react'
import { fallbackCategory } from '../../lib/categories'
import type { Category, EventItem } from '../../types'
import { Sheet } from '../ui/Sheet'

interface CategoryManagerProps {
  categories: Category[]
  events: EventItem[]
  onDelete: (id: string) => void
  onClose: () => void
}

/** Solo se monta en modo Admin. */
export function CategoryManager({ categories, events, onDelete, onClose }: CategoryManagerProps) {
  const [pendingId, setPendingId] = useState<string | null>(null)
  const onlyOne = categories.length <= 1

  return (
    <Sheet title="Gestionar categorías" onClose={onClose}>
      {onlyOne && <p className="mb-3 text-sm text-yellow-200">Tiene que quedar al menos una categoría.</p>}
      <ul className="space-y-2">
        {categories.map((c) => {
          const count = events.filter((e) => e.categoryId === c.id).length
          const fallback = fallbackCategory(categories, c.id)
          return (
            <li key={c.id} className="rounded-lg border border-white/10 p-3">
              <div className="flex items-center gap-2">
                <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
                <span className="min-w-0 flex-1 text-sm wrap-break-word">{c.name}</span>
                <span className="shrink-0 text-xs text-zinc-400">{count} act.</span>
                <button type="button" className="btn btn-ghost shrink-0" disabled={onlyOne}
                  aria-label={`Eliminar ${c.name}`} onClick={() => setPendingId(c.id)}>
                  ×
                </button>
              </div>
              {pendingId === c.id && fallback && (
                <div role="alert" className="fade-in mt-2 space-y-2 text-sm">
                  <p className="text-yellow-200">
                    {count > 0
                      ? `${count === 1 ? '1 actividad pasará' : `${count} actividades pasarán`} a «${fallback.name}».`
                      : 'No tiene actividades asignadas.'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="btn border-red-500 text-red-300"
                      onClick={() => { onDelete(c.id); setPendingId(null) }}>
                      Eliminar categoría
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setPendingId(null)}>Conservar</button>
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
