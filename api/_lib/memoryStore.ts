import { mockCategories } from '../../src/data/mockCategories.js'
import { mockEvents } from '../../src/data/mockEvents.js'
import type { Category, EventItem, HistoryLog, Task } from '../../src/types/index.js'
import type { PushSubscriptionData, Store } from './store.js'

interface Memory {
  categories: Category[]
  events: EventItem[]
  logs: HistoryLog[]
  hits: Map<string, number[]>
  subscriptions: PushSubscriptionData[]
  reminders: Set<string>
  tasks: Task[]
}

// En `globalThis` para que sobreviva a las recargas de módulos del servidor de desarrollo.
const holder = globalThis as { agendaMemory?: Memory }

/** Datos de prueba que se pierden al reiniciar. Solo desarrollo. */
export function memoryStore(): Store {
  const db: Memory = (holder.agendaMemory ??= { categories: [...mockCategories], events: [...mockEvents], logs: [], hits: new Map(), subscriptions: [], reminders: new Set(), tasks: [] })
  db.tasks ??= []
  return {
    demo: true,
    saveSubscription: async (subscription) => {
      db.subscriptions = [...db.subscriptions.filter((s) => s.endpoint !== subscription.endpoint), subscription]
    },
    listSubscriptions: async () => db.subscriptions,
    deleteSubscription: async (endpoint) => {
      db.subscriptions = db.subscriptions.filter((s) => s.endpoint !== endpoint)
    },
    claimReminder: async (eventId, occurrence, minutesBefore) => {
      const key = `${eventId}|${occurrence}|${minutesBefore}`
      if (db.reminders.has(key)) return false
      db.reminders.add(key)
      return true
    },
    releaseReminder: async (eventId, occurrence, minutesBefore) => void db.reminders.delete(`${eventId}|${occurrence}|${minutesBefore}`),
    pruneReminders: async () => {},
    listCategories: async () => db.categories,
    insertCategory: async (category) => void db.categories.push(category),
    listEvents: async () => db.events,
    listLogs: async (limit) => db.logs.slice(-limit),
    async apply(changes, deleteCategoryId) {
      for (const { eventId, event, log } of changes) {
        const index = db.events.findIndex((e) => e.id === eventId)
        if (!event) db.events = db.events.filter((e) => e.id !== eventId)
        else if (index < 0) db.events = [...db.events, event]
        else db.events = db.events.with(index, event)
        db.logs.push(log)
      }
      if (deleteCategoryId) db.categories = db.categories.filter((c) => c.id !== deleteCategoryId)
    },
    listTasks: async () => db.tasks,
    insertTask: async (task) => void db.tasks.push(task),
    async setTaskCompleted(id, completed) {
      const index = db.tasks.findIndex((t) => t.id === id)
      const task = db.tasks[index]
      if (!task) return null
      if (task.completed === completed) return task
      const { completedAt: _old, ...rest } = task
      const next: Task = { ...rest, completed, ...(completed && { completedAt: new Date().toISOString() }) }
      db.tasks = db.tasks.with(index, next)
      return next
    },
    async deleteTask(id) {
      const before = db.tasks.length
      db.tasks = db.tasks.filter((t) => t.id !== id)
      return db.tasks.length < before
    },
    async hit(key, windowSeconds) {
      const recent = (db.hits.get(key) ?? []).filter((t) => t > Date.now() - windowSeconds * 1000)
      db.hits.set(key, [...recent, Date.now()])
      return recent.length + 1
    },
    clearHits: async (key) => void db.hits.delete(key),
  }
}
