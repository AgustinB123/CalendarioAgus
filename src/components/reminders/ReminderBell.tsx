import { describeReminder } from '../../data/reminderOptions'
import type { Reminder } from '../../types'

export function BellIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="inline size-3.5 shrink-0 text-yellow-300" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />
    </svg>
  )
}

/** Muestra el detalle como texto: en pantallas táctiles no hay tooltip. */
export function ReminderBell({ reminder }: { reminder: Reminder }) {
  const detail = describeReminder(reminder)
  return (
    <span className="flex items-center gap-1 text-yellow-200/90" title={`Recordatorio: ${detail}`}>
      <BellIcon />
      <span className="sr-only">Recordatorio:</span>
      {detail}
    </span>
  )
}
