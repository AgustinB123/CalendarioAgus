/** Anticipaciones de los recordatorios: se guardan en minutos y se muestran en la unidad más natural. */

export type LeadUnit = 'minutes' | 'hours' | 'days'

export const UNIT_MINUTES: Record<LeadUnit, number> = { minutes: 1, hours: 60, days: 1440 }
export const UNIT_LABELS: [LeadUnit, string][] = [['minutes', 'minutos'], ['hours', 'horas'], ['days', 'días']]

/** Máximo de recordatorios adicionales por actividad. */
export const MAX_LEADS = 6
/** Máxima anticipación: 30 días. */
export const MAX_LEAD_MINUTES = 30 * 1440

/** `null` si la cantidad no es un entero positivo o supera el máximo. */
export function toMinutes(amount: unknown, unit: unknown): number | null {
  if (typeof amount !== 'number' || !Number.isInteger(amount) || amount < 1) return null
  if (unit !== 'minutes' && unit !== 'hours' && unit !== 'days') return null
  const minutes = amount * UNIT_MINUTES[unit]
  return minutes <= MAX_LEAD_MINUTES ? minutes : null
}

/** 120 → «2 horas»; 90 → «90 minutos»; 2880 → «2 días». */
export function formatLead(minutes: number): string {
  const [amount, one, many] =
    minutes % 1440 === 0 ? [minutes / 1440, 'día', 'días']
    : minutes % 60 === 0 ? [minutes / 60, 'hora', 'horas']
    : [minutes, 'minuto', 'minutos']
  return `${amount} ${amount === 1 ? one : many}`
}

/** «2 días, 6 horas y 10 minutos». */
export const describeLeads = (leads: number[]) =>
  new Intl.ListFormat('es', { style: 'long', type: 'conjunction' }).format([...leads].sort((a, b) => b - a).map(formatLead))
