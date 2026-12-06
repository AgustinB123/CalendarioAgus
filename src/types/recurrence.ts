import type { ISODate, Weekday } from './datetime.js'

/**
 * Regla de repetición. La primera ocurrencia es la `startDate` del evento.
 * `until` es inclusivo; si falta, la serie no tiene fin.
 * `excludedDates` se compara contra la fecha de inicio de cada ocurrencia.
 */
export type RecurrenceConfig =
  | { type: 'none' }
  /** Cada `interval` días (1 = todos los días, 2 = día por medio). */
  | { type: 'daily'; interval: number; until?: ISODate; excludedDates?: ISODate[] }
  /** Días elegidos, cada `interval` semanas. Las semanas empiezan el lunes. */
  | {
      type: 'weekly'
      interval: number
      weekdays: [Weekday, ...Weekday[]]
      until?: ISODate
      excludedDates?: ISODate[]
    }
  /** Días seguidos desde `startDate` del evento hasta `until`, inclusive. */
  | { type: 'dateRange'; until: ISODate; excludedDates?: ISODate[] }
  /** Fechas sueltas adicionales a `startDate`, sin patrón. */
  | { type: 'specificDates'; dates: ISODate[]; excludedDates?: ISODate[] }
