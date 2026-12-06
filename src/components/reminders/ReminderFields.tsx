import { CHANNELS, LEAD_TIMES } from '../../data/reminderOptions'
import type { FormValues } from '../../lib/eventForm'
import { ChoiceChips } from '../ui/ChoiceChips'

interface ReminderFieldsProps {
  values: FormValues
  onChange: (changes: Partial<FormValues>) => void
}

export function ReminderFields({ values, onChange }: ReminderFieldsProps) {
  const { channels } = values
  return (
    <div className="space-y-3">
      <label className="flex min-h-10 items-center justify-between gap-3 text-sm">
        ¿Querés que te lo recordemos?
        <input type="checkbox" role="switch" className="switch" checked={values.remind} onChange={(e) => onChange({ remind: e.target.checked })} />
      </label>
      {values.remind && (
        <div className="fade-in space-y-3 rounded-lg border border-amber-300/25 bg-yellow-300/5 p-3">
          <ChoiceChips label="Anticipación" options={LEAD_TIMES} isSelected={(m) => m === values.minutesBefore}
            onToggle={(m) => onChange({ minutesBefore: m })} />
          <ChoiceChips label="Canales de aviso" options={CHANNELS} isSelected={(c) => channels.includes(c)}
            onToggle={(c) => onChange({ channels: channels.includes(c) ? channels.filter((x) => x !== c) : [...channels, c] })} />
          <p className="text-xs text-zinc-400">Por ahora se guarda tu elección: los avisos todavía no se envían solos.</p>
        </div>
      )}
    </div>
  )
}
