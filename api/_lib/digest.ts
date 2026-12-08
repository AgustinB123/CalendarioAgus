import { formatDate, now, toTime } from '../../src/lib/dates.js'
import { sortTasks } from '../../src/lib/tasks.js'
import { getDay } from '../../src/lib/scheduleEngine.js'
import type { EventItem, ISODate, Task } from '../../src/types/index.js'

/** Horas (Argentina) de cada resumen: desde las 8:00, cada 2 horas, sin molestar de madrugada. */
export const DIGEST_HOURS = [8, 10, 12, 14, 16, 18, 20, 22]

/** Clave de la franja actual (`digest-YYYY-MM-DD-HH`), o `null` si ahora no toca resumen. */
export function digestSlot({ date, minutes }: { date: ISODate; minutes: number } = now()): string | null {
  const hour = Math.floor(minutes / 60)
  return DIGEST_HOURS.includes(hour) ? `digest-${date}-${String(hour).padStart(2, '0')}` : null
}

/** `null` si no hay nada pendiente ni queda nada hoy: en ese caso no se envía nada. */
export function digestMessage(tasks: Task[], events: EventItem[], today: ISODate, minutes: number): string | null {
  const pending = sortTasks(tasks.filter((t) => !t.completed))
  const rest = getDay(events, today).filter((s) => s.allDay || s.end > minutes)
  if (!pending.length && !rest.length) return null

  const blocks: string[] = []
  if (pending.length) {
    const lines = pending.map((t, i) => {
      const due = t.dueDate ? ` — antes del ${formatDate(t.dueDate, { day: 'numeric', month: 'long' })}` : ''
      return `${i + 1}. ${t.title}${due}`
    })
    blocks.push(`📝 Tareas pendientes:\n${lines.join('\n')}`)
  }
  if (rest.length) {
    const lines = rest.map((s) => `• ${s.allDay ? 'Todo el día' : `${toTime(s.start)}–${toTime(s.end % 1440)}`} · ${s.event.title}`)
    blocks.push(`📅 Lo que queda para hoy en el calendario:\n${lines.join('\n')}`)
  }
  return blocks.join('\n\n')
}
