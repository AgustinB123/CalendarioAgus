import { useState, type FormEvent } from 'react'
import type { ActionResult } from '../../hooks/useAgenda'
import { diffDays, formatDate } from '../../lib/dates'
import { sortTasks, TASK_TITLE_MAX } from '../../lib/tasks'
import type { ISODate, Task } from '../../types'

interface TasksPanelProps {
  tasks: Task[]
  today: ISODate
  isAdmin: boolean
  onAdd: (task: { title: string; dueDate?: ISODate }) => ActionResult
  onToggle: (id: string, completed: boolean) => ActionResult
  /** Solo Admin. */
  onDelete: (id: string) => void
}

function dueLabel(due: ISODate, today: ISODate) {
  const days = diffDays(today, due)
  const date = formatDate(due, { day: 'numeric', month: 'long' })
  if (days < 0) return { text: `Venció el ${date}`, late: true }
  if (days === 0) return { text: 'Vence hoy', late: true }
  if (days === 1) return { text: 'Vence mañana', late: false }
  return { text: `Antes del ${date}`, late: false }
}

/** Cosas por hacer, sin horario fijo. Cualquiera agrega y tilda; solo Admin elimina. */
export function TasksPanel({ tasks, today, isAdmin, onAdd, onToggle, onDelete }: TasksPanelProps) {
  const [title, setTitle] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [busy, setBusy] = useState(false)
  const sorted = sortTasks(tasks)
  const open = sorted.filter((t) => !t.completed)
  const done = sorted.filter((t) => t.completed)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const clean = title.trim()
    if (!clean || busy) return
    setBusy(true)
    const problem = await onAdd({ title: clean, ...(dueDate && { dueDate: dueDate as ISODate }) })
    setBusy(false)
    if (!problem) {
      setTitle('')
      setDueDate('')
    }
  }

  const row = (task: Task) => {
    const due = task.dueDate && dueLabel(task.dueDate, today)
    return (
      <li key={task.id} className="flex items-start gap-3 rounded-lg border border-white/10 px-3 py-2">
        <input type="checkbox" checked={task.completed} aria-label={`Marcar «${task.title}» como hecha`}
          className="mt-1 size-5 shrink-0 cursor-pointer accent-yellow-400"
          onChange={(e) => void onToggle(task.id, e.target.checked)} />
        <div className={`min-w-0 flex-1 ${task.completed ? 'text-zinc-500 line-through' : ''}`}>
          <p className="text-sm wrap-break-word">{task.title}</p>
          {task.notes && <p className="text-xs text-zinc-400 wrap-break-word">{task.notes}</p>}
          {due && <p className={`text-xs ${!task.completed && due.late ? 'text-red-300' : 'text-zinc-400'}`}>{due.text}</p>}
        </div>
        {isAdmin && (
          <button type="button" className="btn btn-ghost" aria-label={`Eliminar «${task.title}»`}
            onClick={() => window.confirm(`¿Eliminar «${task.title}» definitivamente?`) && onDelete(task.id)}>
            ✕
          </button>
        )}
      </li>
    )
  }

  return (
    <section className="panel space-y-3" aria-label="Tareas pendientes">
      <h2 className="font-semibold">📝 Tareas pendientes / Cosas por hacer</h2>
      <form onSubmit={submit} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_11rem_auto] sm:items-end">
        <label className="field">Nueva tarea
          <input className="input" value={title} maxLength={TASK_TITLE_MAX} placeholder="Ej: Inscribirme a beca bis"
            onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="field">Fecha límite (opcional)
          <input type="date" className="input" value={dueDate} min={today} onChange={(e) => setDueDate(e.target.value)} />
        </label>
        <button type="submit" className="btn btn-gold" disabled={busy || !title.trim()}>+ Agregar</button>
      </form>
      {open.length ? <ul className="space-y-2">{open.map(row)}</ul> : <p className="text-sm text-zinc-400">No tenés tareas pendientes.</p>}
      {done.length > 0 && (
        <details open>
          <summary className="min-h-6 cursor-pointer text-sm text-zinc-400">Hechas ({done.length})</summary>
          <ul className="mt-2 space-y-2">{done.map(row)}</ul>
        </details>
      )}
    </section>
  )
}
