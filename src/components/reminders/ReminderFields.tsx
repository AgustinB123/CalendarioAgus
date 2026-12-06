import { useState } from 'react'
import { CHANNELS, QUICK_LEADS } from '../../data/reminderOptions'
import type { FormValues } from '../../lib/eventForm'
import { formatLead, MAX_LEADS, toMinutes, UNIT_LABELS, type LeadUnit } from '../../lib/leadTime'
import { ChoiceChips } from '../ui/ChoiceChips'

interface ReminderFieldsProps {
  values: FormValues
  onChange: (changes: Partial<FormValues>) => void
  isAdmin: boolean
}

export function ReminderFields({ values, onChange, isAdmin }: ReminderFieldsProps) {
  const { channels, leads } = values
  const [amount, setAmount] = useState('')
  const [unit, setUnit] = useState<LeadUnit>('minutes')
  const [problem, setProblem] = useState('')
  const full = leads.length >= MAX_LEADS

  function add(minutes: number | null) {
    if (minutes === null) return setProblem('Poné un número entero mayor a 0, hasta 30 días.')
    setProblem('')
    if (!leads.includes(minutes)) onChange({ leads: [...leads, minutes].sort((a, b) => a - b) })
  }

  function addCustom() {
    const value = amount.trim() === '' ? NaN : Number(amount)
    add(toMinutes(value, unit))
    if (toMinutes(value, unit) !== null) setAmount('')
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-zinc-300">
        {isAdmin
          ? 'Siempre te avisamos por Telegram 1 minuto antes de que empiece. Acá podés sumar más avisos.'
          : 'Los avisos se envían solo para las actividades que Agustín crea o aprueba.'}
      </p>
      <div className="space-y-3 rounded-lg border border-amber-300/25 bg-yellow-300/5 p-3">
        <p className="text-sm font-medium text-zinc-200">Recordatorios adicionales</p>
        {leads.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="Recordatorios agregados">
            {leads.map((minutes) => (
              <li key={minutes} className="chip chip-on flex items-center gap-1 px-3">
                {formatLead(minutes)} antes
                <button type="button" className="px-1" aria-label={`Quitar el aviso de ${formatLead(minutes)} antes`}
                  onClick={() => onChange({ leads: leads.filter((m) => m !== minutes) })}>✕</button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <label className="field w-24">Cantidad
            <input className="input" type="number" inputMode="numeric" min={1} value={amount} placeholder="Ej. 2"
              onChange={(e) => setAmount(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom() } }} />
          </label>
          <label className="field w-32">Unidad
            <select className="input" value={unit} onChange={(e) => setUnit(e.target.value as LeadUnit)}>
              {UNIT_LABELS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <button type="button" className="btn btn-ghost" disabled={full} onClick={addCustom}>+ Agregar recordatorio</button>
        </div>
        {problem && <p role="alert" className="text-sm text-red-400">{problem}</p>}
        {full && <p className="text-xs text-zinc-400">Llegaste al máximo de {MAX_LEADS} recordatorios.</p>}
        <div role="group" aria-label="Atajos" className="flex flex-wrap gap-2">
          {QUICK_LEADS.map(([minutes, label]) => (
            <button key={minutes} type="button" className="chip border-white/15 px-3 text-zinc-300" disabled={full || leads.includes(minutes)}
              onClick={() => add(minutes)}>+ {label}</button>
          ))}
        </div>
        {leads.length > 0 && (
          <ChoiceChips label="Canales de los avisos adicionales" options={CHANNELS} isSelected={(c) => channels.includes(c)}
            onToggle={(c) => onChange({ channels: channels.includes(c) ? channels.filter((x) => x !== c) : [...channels, c] })} />
        )}
      </div>
    </div>
  )
}
