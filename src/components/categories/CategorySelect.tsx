import { useState } from 'react'
import type { Category } from '../../types'
import { NewCategoryForm } from './NewCategoryForm'

interface CategorySelectProps {
  categories: Category[]
  value: string
  onChange: (id: string) => void
  onCreate: (data: Omit<Category, 'id'>) => Promise<Category | null>
}

export function CategorySelect({ categories, value, onChange, onCreate }: CategorySelectProps) {
  const [adding, setAdding] = useState(false)
  return (
    <div className="space-y-2">
      <div role="radiogroup" aria-label="Categoría">
        <p className="mb-1 text-sm text-zinc-300">Categoría</p>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => {
            const on = c.id === value
            return (
              <button key={c.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(c.id)}
                className={`chip max-w-full px-3 ${on ? 'chip-on' : 'border-white/15 text-zinc-300'}`}>
                <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
                <span className="min-w-0 truncate">{c.name}</span>
              </button>
            )
          })}
          {!adding && (
            <button type="button" className="chip border-dashed border-yellow-300/60 px-3 text-yellow-200" onClick={() => setAdding(true)}>
              + Nueva categoría
            </button>
          )}
        </div>
      </div>
      {adding && (
        <NewCategoryForm categories={categories} onCancel={() => setAdding(false)}
          onCreate={async (data) => {
            const created = await onCreate(data)
            if (!created) return false
            onChange(created.id)
            setAdding(false)
            return true
          }} />
      )}
    </div>
  )
}
