import { useState, type KeyboardEvent } from 'react'
import { MAX_NAME, nameError, PALETTE } from '../../lib/categories'
import type { Category } from '../../types'

interface NewCategoryFormProps {
  categories: Category[]
  /** `false` = no se pudo guardar. */
  onCreate: (data: Omit<Category, 'id'>) => Promise<boolean>
  onCancel: () => void
}

/** No usa `<form>` porque se muestra dentro del formulario de actividad. */
export function NewCategoryForm({ categories, onCreate, onCancel }: NewCategoryFormProps) {
  const [name, setName] = useState('')
  const [color, setColor] = useState<Category['color']>(PALETTE[0]![0])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const custom = !PALETTE.some(([value]) => value === color)

  async function create() {
    if (saving) return
    const problem = nameError(name, categories)
    if (problem) return setError(problem)
    setSaving(true)
    if (!(await onCreate({ name, color }))) {
      setError('No se pudo guardar la categoría. Probá de nuevo.')
      setSaving(false)
    }
  }

  function onKeyDown(e: KeyboardEvent) {
    // Enter guarda la categoría, no la actividad.
    if (e.key !== 'Enter') return
    e.preventDefault()
    void create()
  }

  return (
    <div className="fade-in space-y-3 rounded-lg border border-amber-300/25 bg-yellow-300/5 p-3">
      <label className="field">Nombre de la categoría
        <input autoFocus className="input" value={name} maxLength={MAX_NAME} onKeyDown={onKeyDown}
          onChange={(e) => { setName(e.target.value); setError(null) }} />
      </label>
      <div role="group" aria-label="Color" className="flex flex-wrap items-center gap-2">
        {PALETTE.map(([value, label]) => (
          <button key={value} type="button" aria-label={label} aria-pressed={color === value} onClick={() => setColor(value)}
            className={`size-10 rounded-full border-2 transition ${color === value ? 'scale-110 border-white' : 'border-transparent'}`}
            style={{ backgroundColor: value }} />
        ))}
        <label className={`chip px-3 ${custom ? 'chip-on' : 'border-white/15'}`}>
          <input type="color" className="size-6 cursor-pointer rounded border-0 bg-transparent p-0" value={color}
            onChange={(e) => setColor(e.target.value as Category['color'])} />
          Personalizado
        </label>
      </div>
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-gold" disabled={saving} onClick={() => void create()}>{saving ? 'Guardando…' : 'Guardar categoría'}</button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Descartar</button>
      </div>
    </div>
  )
}
