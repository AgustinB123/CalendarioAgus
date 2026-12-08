import { normalizeReminder } from '../../src/lib/validation.js'
import type { Category, EventItem, HistoryLog, ISODate, Task, UserRole } from '../../src/types/index.js'

export interface CategoryRow {
  id: string
  name: string
  color_hex: string
}

export interface EventRow {
  id: string
  title: string
  description: string | null
  location: string | null
  category_id: string
  start_date: ISODate
  schedule: EventItem['schedule']
  recurrence: EventItem['recurrence']
  excluded_dates: ISODate[]
  allow_overlap: boolean
  reminder: EventItem['reminder'] | null
  created_at: string
  created_by_role: UserRole
  updated_at: string | null
  updated_by_role: UserRole | null
}

export interface LogRow {
  id: string
  event_id: string
  action: HistoryLog['action']
  actor_role: UserRole
  actor_name: string
  previous_data: EventItem | null
  new_data: EventItem | null
  created_at: string
  scope: string | null
  dates: ISODate[] | null
  undone_log_id: string | null
}

export const toCategory = (row: CategoryRow): Category => ({ id: row.id, name: row.name, color: row.color_hex as Category['color'] })

export function toEventRow(event: EventItem): EventRow {
  const rule = { ...event.recurrence }
  const excluded = rule.type === 'none' ? [] : (rule.excludedDates ?? [])
  if (rule.type !== 'none') delete rule.excludedDates
  return {
    id: event.id,
    title: event.title,
    description: event.description ?? null,
    location: event.location ?? null,
    category_id: event.categoryId,
    start_date: event.startDate,
    schedule: event.schedule,
    recurrence: rule,
    excluded_dates: excluded,
    allow_overlap: event.allowOverlap,
    reminder: event.reminder ?? null,
    created_at: event.createdAt,
    created_by_role: event.createdByRole,
    updated_at: event.updatedAt ?? null,
    updated_by_role: event.updatedByRole ?? null,
  }
}

export function toEvent(row: EventRow): EventItem {
  const recurrence =
    row.recurrence.type !== 'none' && row.excluded_dates.length
      ? { ...row.recurrence, excludedDates: row.excluded_dates }
      : row.recurrence
  return {
    id: row.id,
    title: row.title,
    ...(row.description && { description: row.description }),
    ...(row.location && { location: row.location }),
    categoryId: row.category_id,
    startDate: row.start_date,
    schedule: row.schedule,
    recurrence,
    allowOverlap: row.allow_overlap,
    ...(row.reminder && { reminder: normalizeReminder(row.reminder) }),
    createdAt: row.created_at,
    createdByRole: row.created_by_role,
    ...(row.updated_at && { updatedAt: row.updated_at }),
    ...(row.updated_by_role && { updatedByRole: row.updated_by_role }),
  }
}

export function toLogRow(log: HistoryLog): LogRow {
  return {
    id: log.id,
    event_id: log.eventId,
    action: log.action,
    actor_role: log.role,
    actor_name: log.actor,
    previous_data: log.before,
    new_data: log.after,
    created_at: log.timestamp,
    scope: log.action === 'delete' ? log.scope : null,
    dates: log.action === 'delete' ? log.dates : null,
    undone_log_id: log.action === 'undo' ? log.undoneLogId : null,
  }
}

/** Las filas las escribe solo el servidor, con datos ya validados. */
export function toLog(row: LogRow): HistoryLog {
  return {
    id: row.id,
    eventId: row.event_id,
    action: row.action,
    role: row.actor_role,
    actor: row.actor_name,
    before: row.previous_data,
    after: row.new_data,
    timestamp: row.created_at,
    ...(row.action === 'delete' && { scope: row.scope, dates: row.dates ?? [] }),
    ...(row.action === 'undo' && { undoneLogId: row.undone_log_id }),
  } as HistoryLog
}

export interface TaskRow {
  id: string
  title: string
  notes: string | null
  due_date: ISODate | null
  completed: boolean
  completed_at: string | null
  created_by: UserRole
  created_at: string
}

export const toTaskRow = (task: Task): TaskRow => ({
  id: task.id,
  title: task.title,
  notes: task.notes ?? null,
  due_date: task.dueDate ?? null,
  completed: task.completed,
  completed_at: task.completedAt ?? null,
  created_by: task.createdBy,
  created_at: task.createdAt,
})

export const toTask = (row: TaskRow): Task => ({
  id: row.id,
  title: row.title,
  ...(row.notes && { notes: row.notes }),
  ...(row.due_date && { dueDate: row.due_date }),
  completed: row.completed,
  ...(row.completed_at && { completedAt: row.completed_at }),
  createdBy: row.created_by,
  createdAt: row.created_at,
})
