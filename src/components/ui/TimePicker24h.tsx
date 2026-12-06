import { useEffect, useState } from 'react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import type { LocalTime } from '../../types'
import { Sheet } from './Sheet'
import { TimeOptions } from './TimeOptions'

interface TimePicker24hProps {
  label: string
  value: LocalTime | ''
  onChange: (value: LocalTime) => void
  allow24?: boolean
}

/** Selector en formato 24 h: hoja inferior en pantallas táctiles o angostas, panel en escritorio. */
export function TimePicker24h({ label, value, onChange, allow24 = false }: TimePicker24hProps) {
  const [open, setOpen] = useState(false)
  const touch = useMediaQuery('(max-width: 639px), (pointer: coarse)')

  // En escritorio, Escape cierra el panel y no todo el formulario. Se escucha en la
  // ventana porque Safari no enfoca los botones al hacer clic.
  useEffect(() => {
    if (!open || touch) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      e.preventDefault()
      setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [open, touch])

  const options = <TimeOptions value={value} onChange={onChange} allow24={allow24} touch={touch} />

  return (
    <div className="min-w-0">
      <p className="text-sm text-zinc-300">{label}</p>
      <button type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={`${label}: ${value || 'sin elegir'}`}
        onClick={() => setOpen((o) => !o)}
        className={`input flex cursor-pointer items-center justify-center text-lg font-semibold tabular-nums ${open ? 'border-yellow-300 text-yellow-200' : ''}`}>
        {value || '--:--'}
      </button>
      {open && touch && (
        <Sheet title={`${label} · ${value || '--:--'}`} onClose={() => setOpen(false)}
          footer={<button type="button" className="btn btn-gold min-h-12 w-full" onClick={() => setOpen(false)}>Listo</button>}>
          {options}
        </Sheet>
      )}
      {open && !touch && (
        <div className="fade-in mt-2 rounded-lg border border-amber-300/30 bg-zinc-950/60 p-2">
          {options}
          <button type="button" className="btn btn-gold mt-2 w-full" onClick={() => setOpen(false)}>Listo</button>
        </div>
      )}
    </div>
  )
}
