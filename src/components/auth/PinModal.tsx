import { useEffect, useRef, useState } from 'react'
import { verifyPin, type PinResult } from '../../lib/verifyPin'

interface PinModalProps {
  onClose: () => void
  onSuccess: () => void
}

const messages: Record<Exclude<PinResult, 'ok'>, string> = {
  invalid: 'PIN incorrecto.',
  locked: 'Demasiados intentos. Esperá unos minutos.',
  unavailable: 'La verificación no está disponible en este momento.',
}

export function PinModal({ onClose, onSuccess }: PinModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [pin, setPin] = useState('')
  const [checking, setChecking] = useState(false)
  const [result, setResult] = useState<PinResult | null>(null)
  /** Cambia en cada error para reiniciar la animación. */
  const [attempt, setAttempt] = useState(0)
  const success = result === 'ok'
  const failed = result !== null && !success

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!success) return
    const timer = setTimeout(onSuccess, 700)
    return () => clearTimeout(timer)
  }, [success, onSuccess])

  async function handleChange(value: string) {
    const next = value.replace(/\D/g, '').slice(0, 4)
    setPin(next)
    setResult(null)
    if (next.length < 4) return

    setChecking(true)
    const outcome = await verifyPin(next)
    // Si se cerró el modal mientras se verificaba, no se concede el acceso.
    if (!dialogRef.current?.open) return
    setChecking(false)
    setResult(outcome)
    if (outcome !== 'ok') {
      setPin('')
      setAttempt((n) => n + 1)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="pin-title"
      className="m-auto w-[min(20rem,calc(100%-2rem))] bg-transparent text-zinc-100 backdrop:bg-black/50 backdrop:backdrop-blur-sm"
    >
      <div
        key={attempt}
        className={`rounded-2xl border bg-zinc-900/70 p-6 text-center backdrop-blur-xl transition-all duration-500 ${
          success ? 'border-amber-300 shadow-[0_0_60px_-10px] shadow-amber-400' : failed ? 'shake border-red-500' : 'border-white/15'
        }`}
      >
        <h2 id="pin-title" className="text-lg font-semibold">Acceso de Agustín</h2>
        <p className="mt-1 text-sm text-zinc-400">Ingresá el PIN de 4 dígitos</p>

        <label className="relative mt-5 flex justify-center gap-3">
          <span className="sr-only">PIN</span>
          <input
            ref={inputRef}
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={pin}
            readOnly={checking || success}
            aria-invalid={failed}
            onChange={(event) => void handleChange(event.target.value)}
            className="peer absolute inset-0 size-full cursor-text text-base opacity-0"
          />
          {[0, 1, 2, 3].map((index) => (
            <span
              key={index}
              aria-hidden
              className={`grid h-14 w-12 place-items-center rounded-xl border text-2xl transition-colors ${
                success ? 'border-amber-300 text-amber-300' : failed ? 'border-red-500' : index === pin.length ? 'border-white/15 peer-focus:border-amber-400' : 'border-white/15'
              }`}
            >
              {success || index < pin.length ? '•' : ''}
            </span>
          ))}
        </label>

        <p role="status" className={`mt-3 min-h-10 text-sm ${success ? 'text-amber-300' : 'text-red-400'}`}>
          {checking ? <span className="text-zinc-400">Verificando…</span> : success ? '¡Bienvenido, Agustín!' : result ? messages[result] : ''}
        </p>

        <button type="button" className="btn btn-ghost mt-2" onClick={() => dialogRef.current?.close()}>
          Cancelar
        </button>
      </div>
    </dialog>
  )
}
