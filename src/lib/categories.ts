import type { Category, EventItem } from '../types/index.js'

export const MAX_NAME = 30
export const MAX_CATEGORIES = 30

export const PALETTE: [Category['color'], string][] = [
  ['#facc15', 'Amarillo'], ['#f59e0b', 'Dorado'], ['#ef4444', 'Rojo'], ['#ec4899', 'Rosa'],
  ['#8b5cf6', 'Violeta'], ['#0ea5e9', 'Celeste'], ['#14b8a6', 'Turquesa'], ['#84cc16', 'Lima'],
]

/** Minúsculas y sin tildes, para comparar nombres. */
export const normalize = (text: string) => text.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')

const isColor = (value: unknown): value is Category['color'] =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)

/** Valida datos de origen no confiable (almacenamiento local, y luego la API). */
export function parseCategories(data: unknown): Category[] {
  if (!Array.isArray(data)) return []
  const seen = new Set<string>()
  const result: Category[] = []
  for (const item of data as unknown[]) {
    if (typeof item !== 'object' || item === null) continue
    const { id, name, color } = item as Record<string, unknown>
    if (typeof id !== 'string' || !id || seen.has(id)) continue
    if (typeof name !== 'string' || !name.trim() || name.length > MAX_NAME || !isColor(color)) continue
    seen.add(id)
    result.push({ id, name: name.trim(), color })
  }
  return result.slice(0, MAX_CATEGORIES)
}

export function nameError(name: string, categories: Category[]): string | null {
  const clean = normalize(name)
  if (!clean) return 'Escribí un nombre.'
  if (name.trim().length > MAX_NAME) return `Usá hasta ${MAX_NAME} caracteres.`
  if (clean === 'todas' || categories.some((c) => normalize(c.name) === clean)) return 'Ya existe una categoría con ese nombre.'
  if (categories.length >= MAX_CATEGORIES) return `El máximo es ${MAX_CATEGORIES} categorías.`
  return null
}

/** Categoría que recibe las actividades de una eliminada: `Personal` o la primera disponible. */
export function fallbackCategory(categories: Category[], excludedId?: string): Category | undefined {
  const rest = categories.filter((c) => c.id !== excludedId)
  return rest.find((c) => normalize(c.name) === 'personal') ?? rest[0]
}

/** Reasigna las actividades cuya categoría ya no existe. */
export function reassignOrphans(events: EventItem[], categories: Category[]): EventItem[] {
  const known = new Set(categories.map((c) => c.id))
  const fallback = fallbackCategory(categories)
  if (!fallback) return events
  return events.map((e) => (known.has(e.categoryId) ? e : { ...e, categoryId: fallback.id }))
}
