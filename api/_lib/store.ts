import type { Category, EventItem, HistoryLog, Task } from '../../src/types/index.js'
import { HttpError } from './http.js'
import { memoryStore } from './memoryStore.js'
import { supabaseStore } from './supabaseStore.js'

export interface Change {
  eventId: string
  /** `null` = la actividad deja de existir. */
  event: EventItem | null
  log: HistoryLog
}

export interface PushSubscriptionData {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

export interface Store {
  saveSubscription(subscription: PushSubscriptionData): Promise<void>
  listSubscriptions(): Promise<PushSubscriptionData[]>
  deleteSubscription(endpoint: string): Promise<void>
  /** `true` si este aviso no se había enviado y queda reservado; `false` si ya existía. */
  claimReminder(eventId: string, occurrence: string, minutesBefore: number): Promise<boolean>
  releaseReminder(eventId: string, occurrence: string, minutesBefore: number): Promise<void>
  /** Borra los registros de más de 30 días. */
  pruneReminders(): Promise<void>
  /** `true` si los datos viven en memoria (solo desarrollo). */
  demo: boolean
  listCategories(): Promise<Category[]>
  insertCategory(category: Category): Promise<void>
  listEvents(): Promise<EventItem[]>
  /** De más antiguo a más reciente. */
  listLogs(limit: number): Promise<HistoryLog[]>
  /** Todo o nada. Opcionalmente elimina una categoría en la misma transacción. */
  apply(changes: Change[], deleteCategoryId?: string): Promise<void>
  listTasks(): Promise<Task[]>
  insertTask(task: Task): Promise<void>
  /** `null` si la tarea no existe. Conserva el instante original si ya estaba hecha. */
  setTaskCompleted(id: string, completed: boolean): Promise<Task | null>
  /** `false` si la tarea no existe. */
  deleteTask(id: string): Promise<boolean>
  /** Registra un intento y devuelve cuántos van en la ventana. */
  hit(key: string, windowSeconds: number): Promise<number>
  clearHits(key: string): Promise<void>
}

export function getStore(): Store {
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, AGENDA_LOCAL_DEMO: demo } = process.env
  if (url && key) return supabaseStore(url, key)
  // Solo el servidor de desarrollo activa la memoria; en producción es un error de configuración.
  if (!url && !key && demo === '1') return memoryStore()
  throw new HttpError(503, 'unconfigured')
}
