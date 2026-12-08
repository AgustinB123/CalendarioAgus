import { HttpError } from './http.js'
import { toCategory, toEvent, toEventRow, toLog, toLogRow, toTask, toTaskRow, type CategoryRow, type EventRow, type LogRow, type TaskRow } from './rows.js'
import type { Store } from './store.js'
import { createServiceClient } from './supabase.js'

function check<T>({ data, error }: { data: T; error: { code?: string; message: string } | null }): T {
  if (!error) return data
  // Duplicado o referencia rota: otro cambio llegó primero.
  if (error.code === '23505' || error.code === '23503' || error.message.includes('last_category')) {
    throw new HttpError(409, 'conflict')
  }
  throw new Error(`Supabase: ${error.message}`)
}

export function supabaseStore(url: string, key: string): Store {
  const db = createServiceClient(url, key)
  return {
    demo: false,
    async saveSubscription({ endpoint, keys }) {
      check(await db.from('push_subscriptions').upsert({ endpoint, p256dh: keys.p256dh, auth: keys.auth }, { onConflict: 'endpoint' }))
    },
    async listSubscriptions() {
      const rows = check(await db.from('push_subscriptions').select('endpoint,p256dh,auth').limit(100))
      return (rows as { endpoint: string; p256dh: string; auth: string }[]).map((r) => ({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }))
    },
    async deleteSubscription(endpoint) {
      check(await db.from('push_subscriptions').delete().eq('endpoint', endpoint))
    },
    async claimReminder(eventId, occurrence, minutesBefore) {
      const row = { event_id: eventId, occurrence_start: occurrence, minutes_before: minutesBefore }
      const rows = check(await db.from('sent_reminders').upsert(row, { onConflict: 'event_id,occurrence_start,minutes_before', ignoreDuplicates: true }).select())
      return (rows as unknown[]).length > 0
    },
    async releaseReminder(eventId, occurrence, minutesBefore) {
      check(await db.from('sent_reminders').delete().eq('event_id', eventId).eq('occurrence_start', occurrence).eq('minutes_before', minutesBefore))
    },
    async pruneReminders() {
      check(await db.from('sent_reminders').delete().lt('sent_at', new Date(Date.now() - 30 * 864e5).toISOString()))
    },
    async listCategories() {
      const rows = check(await db.from('categories').select('id,name,color_hex').order('created_at').order('id'))
      return (rows as CategoryRow[]).map(toCategory)
    },
    async insertCategory({ id, name, color }) {
      check(await db.from('categories').insert({ id, name, color_hex: color }))
    },
    async listEvents() {
      const rows: EventRow[] = []
      // PostgREST limita cada respuesta: se pide por páginas.
      for (let from = 0; ; from += 1000) {
        const page = check(await db.from('events').select('*').order('created_at').order('id').range(from, from + 999)) as EventRow[]
        rows.push(...page)
        if (page.length < 1000) return rows.map(toEvent)
      }
    },
    async listLogs(limit) {
      const rows = check(await db.from('event_logs').select('*').order('seq', { ascending: false }).limit(limit))
      return (rows as LogRow[]).reverse().map(toLog)
    },
    async apply(changes, deleteCategoryId) {
      check(await db.rpc('apply_changes', {
        p_changes: changes.map((c) => ({ event_id: c.eventId, event: c.event && toEventRow(c.event), log: toLogRow(c.log) })),
        p_delete_category: deleteCategoryId ?? null,
      }))
    },
    async listTasks() {
      const rows = check(await db.from('tasks').select('*').order('created_at').order('id').limit(1000))
      return (rows as TaskRow[]).map(toTask)
    },
    async insertTask(task) {
      check(await db.from('tasks').insert(toTaskRow(task)))
    },
    async setTaskCompleted(id, completed) {
      const current = check(await db.from('tasks').select('completed').eq('id', id).maybeSingle()) as { completed: boolean } | null
      if (!current) return null
      // Marcar una tarea que ya estaba hecha no cambia cuándo se completó.
      if (current.completed === completed) return toTask(check(await db.from('tasks').select('*').eq('id', id).single()) as TaskRow)
      const patch = { completed, completed_at: completed ? new Date().toISOString() : null }
      const row = check(await db.from('tasks').update(patch).eq('id', id).select().maybeSingle()) as TaskRow | null
      return row && toTask(row)
    },
    async deleteTask(id) {
      const rows = check(await db.from('tasks').delete().eq('id', id).select('id'))
      return (rows as unknown[]).length > 0
    },
    async hit(hitKey, windowSeconds) {
      return check(await db.rpc('register_hit', { p_key: hitKey, p_window_seconds: windowSeconds })) as number
    },
    async clearHits(hitKey) {
      check(await db.from('rate_limits').delete().eq('key', hitKey))
    },
  }
}
