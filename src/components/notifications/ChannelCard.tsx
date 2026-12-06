import { useState } from 'react'

interface ChannelCardProps {
  title: string
  disabled: boolean
  /** Devuelve el texto de resultado a mostrar. */
  onTest: () => Promise<string>
}

export function ChannelCard({ title, disabled, onTest }: ChannelCardProps) {
  const [result, setResult] = useState('')
  const [sending, setSending] = useState(false)

  async function run() {
    setSending(true)
    setResult('Enviando…')
    setResult(await onTest())
    setSending(false)
  }
  return (
    <section aria-label={title} className="rounded-xl border border-amber-300/30 bg-white/5 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-yellow-200">{title}</h3>
        <button type="button" className="btn btn-gold" disabled={disabled || sending} onClick={() => void run()}>
          Probar envío
        </button>
      </div>
      <p role="status" className="text-sm wrap-break-word text-zinc-300 not-empty:mt-2">{result}</p>
    </section>
  )
}
