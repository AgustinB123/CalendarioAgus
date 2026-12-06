import type { Reminder, ReminderChannel } from '../types'

export const LEAD_TIMES: [number, string][] = [
  [15, '15 min antes'],
  [30, '30 min antes'],
  [60, '1 hora antes'],
  [1440, '1 día antes'],
]

export const CHANNELS: [ReminderChannel, string][] = [
  ['push', 'Notificación Push (Navegador / PWA)'],
  ['telegram', 'Telegram (Bot)'],
  ['whatsapp', 'WhatsApp'],
]

const SHORT: Record<ReminderChannel, string> = { push: 'Push', telegram: 'Telegram', whatsapp: 'WhatsApp' }

export function describeReminder({ minutesBefore, channels }: Reminder) {
  const lead = LEAD_TIMES.find(([m]) => m === minutesBefore)?.[1] ?? `${minutesBefore} min antes`
  return `${lead} · ${channels.map((c) => SHORT[c]).join(', ')}`
}
