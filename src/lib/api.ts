import type { Category, DeleteScope, EventItem, HistoryLog, ISODate, ReminderChannel, Task } from '../types'

export class ApiError extends Error {
  /** 0 = sin conexión. */
  status: number
  code: string
  constructor(status: number, code = '') {
    super(code || `HTTP ${status}`)
    this.status = status
    this.code = code
  }
}

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api/${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(50_000),
    })
  } catch {
    throw new ApiError(0)
  }
  const data: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const code = typeof data === 'object' && data !== null && 'error' in data ? String(data.error) : ''
    throw new ApiError(response.status, code)
  }
  if (data === null) throw new ApiError(502)
  return data as T
}

export const api = {
  categories: () => request<{ categories: Category[] }>('categories'),
  events: () => request<{ events: EventItem[]; demo: boolean }>('events'),
  history: () => request<{ history: HistoryLog[] }>('logs'),
  createCategory: (data: Omit<Category, 'id'>) => request<{ category: Category }>('categories', 'POST', data),
  deleteCategory: (id: string) => request('categories', 'DELETE', { id }),
  createEvent: (event: EventItem) => request('events', 'POST', { event }),
  updateEvent: (event: EventItem) => request('events', 'PATCH', { id: event.id, event }),
  deleteEvent: (id: string, scope: DeleteScope, date: ISODate) => request('events', 'DELETE', { id, scope, date }),
  tasks: () => request<{ tasks: Task[] }>('tasks'),
  createTask: (task: { title: string; dueDate?: ISODate }) => request('tasks', 'POST', { task }),
  setTaskCompleted: (id: string, completed: boolean) => request('tasks', 'PATCH', { id, completed }),
  deleteTask: (id: string) => request('tasks', 'DELETE', { id }),
  undo: (logId: string) => request('logs/undo', 'POST', { logId }),
  chat: (messages: { role: 'user' | 'assistant'; content: string }[], pending?: string) =>
    request<{ reply: string; pending?: string; mutated?: boolean }>('chat', 'POST', { messages, pending }),
  pushKey: () => request<{ publicKey: string }>('notifications/subscribe'),
  subscribePush: (subscription: PushSubscriptionJSON) => request('notifications/subscribe', 'POST', { subscription }),
  testNotification: (channel: ReminderChannel, message: string) =>
    request<{ message: string }>('notifications/test', 'POST', { channel, message }),
  session: () => request<{ admin: boolean }>('auth/verify-pin'),
  logout: () => request('auth/verify-pin', 'DELETE', {}),
}

export function errorMessage(error: unknown): string {
  const status = error instanceof ApiError ? error.status : -1
  if (status === 0) return 'No hay conexión. Revisá tu internet y volvé a intentar.'
  if (status === 401) return 'La sesión de admin terminó. Volvé a ingresar.'
  if (status === 409 || status === 404) return 'Los datos cambiaron mientras tanto. Revisalos y probá de nuevo.'
  if (status === 429) return 'Demasiados intentos seguidos. Esperá un rato.'
  if (status === 400) return 'El servidor rechazó los datos. Revisá lo que completaste.'
  return 'El servicio no está disponible en este momento.'
}
