import { useState } from 'react'

export interface TestResult {
  ok: boolean
  text: string
}

interface ChannelCardProps {
  title: string
  /** Texto del botón, por ejemplo «Probar Telegram ahora». */
  action: string
  disabled: boolean
  onTest: () => Promise<TestResult>
}

export function ChannelCard({ title, action, disabled, onTest }: ChannelCardProps) {
  const [result, setResult] = useState<TestResult | null>(null)
  const [sending, setSending] = useState(false)

  async function run() {
    setSending(true)
    setResult({ ok: true, text: 'Enviando…' })
    setResult(await onTest())
    setSending(false)
  }
  return (
    <section aria-label={title} className="rounded-xl border border-amber-300/30 bg-white/5 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-yellow-200">{title}</h3>
        <button type="button" className="btn btn-gold" disabled={disabled || sending} onClick={() => void run()}>
          {sending ? 'Enviando…' : action}
        </button>
      </div>
      {result && (
        <p role={result.ok ? 'status' : 'alert'}
          className={`mt-2 text-sm wrap-break-word ${result.ok ? 'text-emerald-300' : 'text-red-300'}`}>
          {result.ok ? '✓ ' : '✗ '}{result.text}
        </p>
      )}
    </section>
  )
}
