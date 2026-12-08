import { parseTaskInput } from '../src/lib/tasks.js'
import { requireAdmin, roleOf } from './_lib/auth.js'
import { handler, HttpError, json, readJson } from './_lib/http.js'
import { getStore } from './_lib/store.js'
import { limitGuestTasks, newTask } from './_lib/taskActions.js'

export const GET = handler(async () => json({ tasks: await getStore().listTasks() }))

/** Cualquiera (invitado o Admin) agrega tareas. */
export const POST = handler(async (request) => {
  const body = await readJson(request)
  const input = parseTaskInput(body.task)
  if (!input) throw new HttpError(400, 'invalid')
  const role = roleOf(request)
  const store = getStore()
  if (role === 'guest') await limitGuestTasks(store, request, 1)
  const task = newTask(input, role)
  await store.insertTask(task)
  return json({ task }, 201)
})

/** Cualquiera marca o desmarca una tarea como hecha. */
export const PATCH = handler(async (request) => {
  const { id, completed } = await readJson(request)
  if (typeof id !== 'string' || typeof completed !== 'boolean') throw new HttpError(400, 'invalid')
  const task = await getStore().setTaskCompleted(id, completed)
  if (!task) throw new HttpError(404, 'not_found')
  return json({ task })
})

/** Solo Admin elimina definitivamente. */
export const DELETE = handler(async (request) => {
  requireAdmin(request)
  const { id } = await readJson(request)
  if (typeof id !== 'string') throw new HttpError(400, 'invalid')
  if (!(await getStore().deleteTask(id))) throw new HttpError(404, 'not_found')
  return json({ ok: true })
})
