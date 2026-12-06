import { describeLeads } from '../lib/leadTime'
import type { Reminder, ReminderChannel } from '../types'

/** Atajos para sumar un recordatorio con un toque, en minutos. No limitan las opciones. */
export const QUICK_LEADS: [number, string][] = [
  [15, '15 min'],
  [60, '1 hora'],
  [1440, '1 día'],
]

export const CHANNELS: [ReminderChannel, string][] = [
  ['push', 'Notificación Push (Navegador / PWA)'],
  ['telegram', 'Telegram (Bot)'],
  ['whatsapp', 'WhatsApp'],
]

const SHORT: Record<ReminderChannel, string> = { push: 'Push', telegram: 'Telegram', whatsapp: 'WhatsApp' }

export function describeReminder({ minutesBefore, channels }: Reminder) {
  return `${describeLeads(minutesBefore)} antes · ${channels.map((c) => SHORT[c]).join(', ')}`
}
