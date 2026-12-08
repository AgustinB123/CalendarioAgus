import type { ISODate, Task } from '../types/index.js'
import { isDate } from './validation.js'

export const TASK_TITLE_MAX = 100
export const TASK_NOTES_MAX = 500

export interface TaskInput {
  title: string
  notes?: string
  dueDate?: ISODate
}

/** Valida lo que llega del cliente o del bot. `null` si es inválido. */
export function parseTaskInput(value: unknown): TaskInput | null {
  if (typeof value !== 'object' || value === null) return null
  const v = value as Record<string, unknown>
  const title = typeof v.title === 'string' ? v.title.trim() : ''
  if (!title || title.length > TASK_TITLE_MAX) return null
  const notes = typeof v.notes === 'string' ? v.notes.trim() : ''
  if (notes.length > TASK_NOTES_MAX) return null
  if (v.dueDate !== undefined && v.dueDate !== null && v.dueDate !== '' && !isDate(v.dueDate)) return null
  return { title, ...(notes && { notes }), ...(isDate(v.dueDate) && { dueDate: v.dueDate }) }
}

/** Pendientes primero (con fecha límite antes que sin ella); hechas al final, las más recientes arriba. */
export function sortTasks(tasks: Task[]): Task[] {
  const open = tasks.filter((t) => !t.completed).sort((a, b) =>
    (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || a.createdAt.localeCompare(b.createdAt))
  const done = tasks.filter((t) => t.completed).sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))
  return [...open, ...done]
}
