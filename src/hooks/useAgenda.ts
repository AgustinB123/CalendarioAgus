import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError, errorMessage } from '../lib/api'
import type { Category, DeleteScope, EventItem, HistoryLog, ISODate, Task, UserRole } from '../types'

interface Data {
  categories: Category[]
  events: EventItem[]
  history: HistoryLog[]
  tasks: Task[]
  demo: boolean
}

/** `null` = salió bien; si no, el mensaje para mostrar. */
export type ActionResult = Promise<string | null>

/** Datos de la agenda en el servidor. Los permisos los verifica la API, no este hook. */
export function useAgenda() {
  const [data, setData] = useState<Data | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [role, setRole] = useState<UserRole>('guest')
  const latest = useRef(0)

  const refresh = useCallback(async () => {
    const turn = ++latest.current
    try {
      const [session, categories, events, tasks] = await Promise.all([api.session(), api.categories(), api.events(), api.tasks()])
      const history = session.admin ? (await api.history()).history : []
      // Si hubo un pedido más nuevo, esta respuesta ya es vieja.
      if (turn !== latest.current) return
      setRole(session.admin ? 'admin' : 'guest')
      setData({ categories: categories.categories, events: events.events, demo: events.demo, history, tasks: tasks.tasks })
      setLoadError(null)
    } catch (error) {
      if (turn === latest.current) setLoadError(errorMessage(error))
    }
  }, [])

  useEffect(() => {
    // Al volver a la pestaña se traen los cambios hechos en otros dispositivos.
    const onFocus = () => void refresh()
    onFocus()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refresh])

  async function run(action: () => Promise<unknown>): ActionResult {
    setActionError(null)
    try {
      await action()
      await refresh()
      return null
    } catch (error) {
      const message = errorMessage(error)
      setActionError(message)
      if (error instanceof ApiError && [401, 404, 409].includes(error.status)) await refresh()
      return message
    }
  }

  return {
    data,
    role,
    loadError,
    actionError,
    dismissError: () => setActionError(null),
    refresh,
    logout: () => run(api.logout),
    save: (event: EventItem, isNew: boolean) => run(() => (isNew ? api.createEvent(event) : api.updateEvent(event))),
    remove: (id: string, scope: DeleteScope, date: ISODate) => run(() => api.deleteEvent(id, scope, date)),
    addTask: (task: { title: string; dueDate?: ISODate }) => run(() => api.createTask(task)),
    setTaskCompleted: (id: string, completed: boolean) => run(() => api.setTaskCompleted(id, completed)),
    removeTask: (id: string) => run(() => api.deleteTask(id)),
    undo: (logId: string) => run(() => api.undo(logId)),
    removeCategory: (id: string) => run(() => api.deleteCategory(id)),
    async createCategory(input: Omit<Category, 'id'>): Promise<Category | null> {
      let created: Category | null = null
      await run(async () => {
        created = (await api.createCategory(input)).category
      })
      return created
    },
  }
}
