import { addDuration, toMinutes } from '../../lib/dates'
import type { FormValues } from '../../lib/eventForm'
import { ChoiceChips } from '../ui/ChoiceChips'
import { TimePicker24h } from '../ui/TimePicker24h'

interface TimeRangeFieldsProps {
  values: FormValues
  onChange: (changes: Partial<FormValues>) => void
}

const DURATIONS: [number, string][] = [[30, '+30 min'], [60, '+1 h'], [90, '+1h 30m'], [120, '+2 h']]

export function TimeRangeFields({ values, onChange }: TimeRangeFieldsProps) {
  const { startTime, endTime } = values
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 items-start gap-3">
        <TimePicker24h label="Desde" value={startTime} onChange={(v) => onChange({ startTime: v })} />
        <TimePicker24h label="Hasta" value={endTime} allow24 onChange={(v) => onChange({ endTime: v })} />
      </div>
      {startTime && (
        <ChoiceChips label="Duración desde «Desde»" options={DURATIONS}
          isSelected={(minutes) => endTime === addDuration(startTime, minutes)}
          onToggle={(minutes) => onChange({ endTime: addDuration(startTime, minutes) })} />
      )}
      {startTime && endTime && toMinutes(endTime) < toMinutes(startTime) && (
        <p className="text-xs text-yellow-200/80">Termina al día siguiente.</p>
      )}
    </div>
  )
}
