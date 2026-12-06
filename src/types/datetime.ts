/** Fecha local `YYYY-MM-DD` (America/Argentina/Buenos_Aires). */
export type ISODate = `${number}-${number}-${number}`

/** Hora local de 24 h `HH:mm`. */
export type LocalTime = `${number}:${number}`

/** Instante con zona, p. ej. `2026-12-05T21:00:00-03:00`. */
export type ISODateTime = string

/** Día de la semana igual que `Date.getDay()`: 0 = domingo … 6 = sábado. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6
