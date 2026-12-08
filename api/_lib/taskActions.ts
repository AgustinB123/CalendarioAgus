import { randomUUID } from 'node:crypto'
import type { TaskInput } from '../../src/lib/tasks.js'
import type { Task, UserRole } from '../../src/types/index.js'
import { clientKey } from './auth.js'
import { HttpError } from './http.js'
import type { Store } from './store.js'

/** Los invitados tienen un tope de tareas nuevas por hora. */
export async function limitGuestTasks(store: Store, request: Request, count: number) {
  for (let i = 0; i < count; i++) {
    const [mine, all] = [await store.hit(`task:${clientKey(request)}`, 3600), await store.hit('task:all', 3600)]
    if (mine > 20 || all > 100) throw new HttpError(429, 'too_many')
  }
}

/** Identidad y autoría las decide el servidor. */
export function newTask(input: TaskInput, role: UserRole): Task {
  return { ...input, id: `task-${randomUUID()}`, completed: false, createdBy: role, createdAt: new Date().toISOString() }
}
