import { useEffect, useState } from 'react'

type Status = 'idle' | 'copied' | 'error'

const labels: Record<Status, string> = {
  idle: 'Compartir enlace',
  copied: '¡Enlace copiado!',
  error: 'No se pudo copiar',
}

export function ShareButton() {
  const [status, setStatus] = useState<Status>('idle')

  useEffect(() => {
    if (status === 'idle') return
    const timer = setTimeout(() => setStatus('idle'), 2000)
    return () => clearTimeout(timer)
  }, [status])

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setStatus('copied')
    } catch {
      // Sin HTTPS (p. ej. al probar por IP desde el celular) no hay portapapeles.
      setStatus('error')
    }
  }

  return (
    <button type="button" onClick={copy} className="btn btn-ghost min-w-40 sm:min-w-44">
      <span key={status} className="fade-in flex items-center gap-2" aria-live="polite">
        <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {status === 'copied' ? (
            <path d="M20 6 9 17l-5-5" />
          ) : (
            <path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" />
          )}
        </svg>
        {labels[status]}
      </span>
    </button>
  )
}
