import { formatDate } from '../../lib/dates'
import { hasDuration, untilOf, type Duration, type FormValues, type Repeat } from '../../lib/eventForm'
import type { ISODate, Weekday } from '../../types'
import { ChoiceChips } from '../ui/ChoiceChips'

interface RecurrenceFieldsProps {
  values: FormValues
  onChange: (changes: Partial<FormValues>) => void
  /** Solo al editar un evento que ya las tiene. */
  hasSpecificDates: boolean
}

const REPEATS: [Repeat, string][] = [
  ['none', 'Solo este día'],
  ['tomorrow', 'También mañana'],
  ['dateRange', 'Días seguidos'],
  ['alternate', 'Día de por medio'],
  ['weekdays', 'Elegir días'],
  ['daily', 'Todos los días'],
  ['weekly', 'Todas las semanas'],
  ['monthly', 'Todos los meses'],
  ['yearly', 'Todos los años'],
]

const DURATIONS: [Duration, string][] = [
  ['week', 'Solo esta semana'],
  ['twoWeeks', '2 semanas'],
  ['month', '1 mes'],
  ['date', 'Hasta una fecha'],
  ['forever', 'Sin fin'],
]

const INTERVAL_LABEL: Partial<Record<Repeat, string>> = {
  daily: 'Cada cuántos días', monthly: 'Cada cuántos meses', yearly: 'Cada cuántos años',
}

const DAYS: [Weekday, string, string][] = [
  [1, 'L', 'Lunes'], [2, 'M', 'Martes'], [3, 'X', 'Miércoles'], [4, 'J', 'Jueves'],
  [5, 'V', 'Viernes'], [6, 'S', 'Sábado'], [0, 'D', 'Domingo'],
]

export function RecurrenceFields({ values, onChange, hasSpecificDates }: RecurrenceFieldsProps) {
  const { repeat, duration, weekdays } = values
  const until = untilOf(values)
  const options: [Repeat, string][] = hasSpecificDates ? [...REPEATS, ['specificDates', 'Fechas sueltas']] : REPEATS

  function chooseRepeat(next: Repeat) {
    onChange({
      repeat: next,
      interval: next === repeat ? values.interval : 1,
      ...(next === 'dateRange' && duration === 'forever' && { duration: 'week' as const }),
      // Aniversarios y pagos no deberían cortarse al mes por defecto.
      ...((next === 'monthly' || next === 'yearly') && next !== repeat && { duration: 'forever' as const }),
    })
  }

  return (
    <div className="space-y-3">
      <ChoiceChips label="Repetición" options={options} isSelected={(v) => v === repeat} onToggle={chooseRepeat} />
      {repeat === 'weekdays' && (
        <div role="group" aria-label="Días de la semana" className="grid grid-cols-7 gap-1">
          {DAYS.map(([day, letter, name]) => {
            const on = weekdays.includes(day)
            return (
              <button key={day} type="button" aria-label={name} aria-pressed={on}
                className={`min-h-10 rounded-lg border text-sm font-semibold ${on ? 'chip-on' : 'border-white/15'}`}
                onClick={() => onChange({ weekdays: on ? weekdays.filter((d) => d !== day) : [...weekdays, day] })}>
                {letter}
              </button>
            )
          })}
        </div>
      )}
      {hasDuration(repeat) && (
        <ChoiceChips label="Duración"
          options={repeat === 'dateRange' ? DURATIONS.filter(([d]) => d !== 'forever') : DURATIONS}
          isSelected={(v) => v === duration} onToggle={(v) => onChange({ duration: v })} />
      )}
      {hasDuration(repeat) && duration === 'date' && (
        <label className="field">Hasta
          <input type="date" className="input" min={values.date} value={values.until}
            onChange={(e) => onChange({ until: e.target.value as ISODate })} />
        </label>
      )}
      {hasDuration(repeat) && duration !== 'date' && until && (
        <p className="text-xs text-yellow-200/80">Hasta el {formatDate(until, { weekday: 'long', day: 'numeric', month: 'long' })}.</p>
      )}
      {['daily', 'weekly', 'weekdays', 'monthly', 'yearly'].includes(repeat) && (
        <label className="field">{INTERVAL_LABEL[repeat] ?? 'Cada cuántas semanas'}
          <input type="number" min={1} max={365} className="input" value={values.interval || ''}
            onChange={(e) => onChange({ interval: Number(e.target.value) })} />
        </label>
      )}
    </div>
  )
}
