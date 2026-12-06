import type { Category } from '../../types'

interface CategoryFilterProps {
  categories: Category[]
  /** `null` = todas. */
  selectedId: string | null
  onSelect: (id: string | null) => void
  /** Solo se pasa en modo Admin. */
  onManage?: () => void
}

export function CategoryFilter({ categories, selectedId, onSelect, onManage }: CategoryFilterProps) {
  const options = [
    { id: null, name: 'Todas', color: '#fbbf24' },
    ...categories,
  ]

  return (
    <div role="group" aria-label="Filtrar por categoría" className="flex flex-wrap gap-2">
      {options.map(({ id, name, color }) => {
        const active = id === selectedId
        return (
          <button
            key={id ?? 'all'}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(id)}
            className={`chip max-w-full ${active ? 'scale-105 text-white' : 'border-white/10 text-zinc-300 hover:border-white/30'}`}
            style={active ? { borderColor: color, backgroundColor: `${color}33`, boxShadow: `0 0 16px -2px ${color}99` } : undefined}
          >
            <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: color }} />
            <span className="min-w-0 truncate">{name}</span>
          </button>
        )
      })}
      {onManage && (
        <button type="button" className="chip border-dashed border-yellow-300/60 text-yellow-200" onClick={onManage}>
          Gestionar
        </button>
      )}
    </div>
  )
}
