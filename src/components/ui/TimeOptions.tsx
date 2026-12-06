import { useState, type KeyboardEvent } from 'react'
import type { LocalTime } from '../../types'

interface TimeOptionsProps {
  value: LocalTime | ''
  onChange: (value: LocalTime) => void
  /** Ofrece `24:00` (fin del día). */
  allow24: boolean
  /** Botones grandes para usar con el pulgar. */
  touch: boolean
}

const pad = (n: number | string) => String(n).padStart(2, '0')
const QUICK_MINUTES = ['00', '15', '30', '45']

export function TimeOptions({ value, onChange, allow24, touch }: TimeOptionsProps) {
  const [hour = '09', minute = '00'] = value ? value.split(':') : []
  /** Texto en edición; `null` = mostrar el valor actual. */
  const [typed, setTyped] = useState<string | null>(null)
  const invalid = typed !== null && typed !== '' && !(/^\d{1,2}$/.test(typed) && Number(typed) <= 59)
  const hours = Array.from({ length: allow24 ? 25 : 24 }, (_, i) => pad(i))
  const size = touch ? 'min-h-12 text-base' : 'min-h-8 text-sm'
  const option = (on: boolean) => `${size} cursor-pointer rounded-lg border tabular-nums disabled:opacity-30 ${on ? 'chip-on' : 'border-white/10 hover:border-yellow-300/60'}`

  const set = (h: string, m: string) => onChange(`${h}:${h === '24' ? '00' : m}` as LocalTime)

  function typeMinute(text: string) {
    setTyped(text)
    if (/^\d{1,2}$/.test(text) && Number(text) <= 59) set(hour, pad(text))
  }

  function onKeyDown(e: KeyboardEvent) {
    // Enter no debe guardar la actividad.
    if (e.key === 'Enter') e.preventDefault()
  }

  return (
    <div className="space-y-3">
      <div role="group" aria-label="Hora">
        <p className="mb-1 text-xs text-zinc-400">Hora</p>
        <div className="grid grid-cols-6 gap-1">
          {hours.map((h) => (
            <button key={h} type="button" aria-pressed={h === hour} className={option(h === hour)} onClick={() => set(h, minute)}>
              {h}
            </button>
          ))}
        </div>
      </div>
      <div role="group" aria-label="Minutos">
        <p className="mb-1 text-xs text-zinc-400">Minutos</p>
        <div className="grid grid-cols-4 gap-1">
          {QUICK_MINUTES.map((m) => (
            <button key={m} type="button" aria-pressed={m === minute} disabled={hour === '24' && m !== '00'}
              className={option(m === minute)} onClick={() => { setTyped(null); set(hour, m) }}>
              :{m}
            </button>
          ))}
        </div>
        <label className="field mt-2">Minutos exactos (00–59)
          <input className="input" inputMode="numeric" maxLength={2} disabled={hour === '24'} aria-invalid={invalid}
            value={typed ?? minute} onKeyDown={onKeyDown} onBlur={() => setTyped(null)}
            onFocus={(e) => e.target.select()} onChange={(e) => typeMinute(e.target.value)} />
        </label>
        {invalid && <p role="alert" className="mt-1 text-xs text-red-400">Escribí un número entre 00 y 59.</p>}
      </div>
    </div>
  )
}
