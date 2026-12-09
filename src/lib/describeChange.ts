import type { Category, EventItem, HistoryLog, ISODate } from '../types'
import { formatDate } from './dates'

const short = (date: ISODate) => formatDate(date, { day: '2-digit', month: '2-digit' })
const time = (e: EventItem) => (e.schedule.allDay ? 'todo el día' : `${e.schedule.startTime}–${e.schedule.endTime}`)

const REPEAT = { none: 'única', daily: 'diaria', weekly: 'semanal', monthly: 'mensual', yearly: 'anual', dateRange: 'días seguidos', specificDates: 'fechas sueltas' }

function differences(a: EventItem, b: EventItem, categoryName: (id: string) => string): string[] {
  const changes: string[] = []
  const compare = (label: string, from: string, to: string) => from !== to && changes.push(`${label}: ${from} → ${to}`)
  compare('Título', a.title, b.title)
  compare('Categoría', categoryName(a.categoryId), categoryName(b.categoryId))
  compare('Fecha', short(a.startDate), short(b.startDate))
  compare('Horario', time(a), time(b))
  compare('Repetición', REPEAT[a.recurrence.type], REPEAT[b.recurrence.type])
  if (changes.length === 0 && JSON.stringify(a.recurrence) !== JSON.stringify(b.recurrence)) changes.push('Cambió el detalle de la repetición')
  compare('Superposición', a.allowOverlap ? 'permitida' : 'no permitida', b.allowOverlap ? 'permitida' : 'no permitida')
  if (JSON.stringify(a.reminder) !== JSON.stringify(b.reminder)) changes.push('Cambió el recordatorio')
  return changes
}

export function describeChange(entry: HistoryLog, categories: Category[]): string {
  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? 'categoría eliminada'
  const summary = (e: EventItem) => `${short(e.startDate)} · ${time(e)} · ${categoryName(e.categoryId)}`
  switch (entry.action) {
    case 'create':
      return summary(entry.after)
    case 'update':
      return differences(entry.before, entry.after, categoryName).join(' · ') || 'Cambios menores'
    case 'delete':
      if (entry.scope === 'day') return `Solo un día: ${entry.dates.map(short).join(', ')}`
      if (entry.scope === 'week') return `La semana: ${entry.dates.map(short).join(', ')}`
      return `${entry.before.recurrence.type === 'none' ? 'Actividad completa' : 'Toda la serie'} · ${summary(entry.before)}`
    case 'undo':
      return !entry.after ? 'Se quitó la actividad' : !entry.before ? 'Se restauró la actividad' : 'Se restauró el estado anterior'
  }
}

export const formatTimestamp = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).format(new Date(iso))
