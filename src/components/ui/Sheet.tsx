import { useEffect, useRef, type ReactNode } from 'react'

interface SheetProps {
  title: string
  onClose: () => void
  children: ReactNode
  /** Pie fijo, siempre visible. */
  footer?: ReactNode
  /** Capa decorativa detrás del contenido. */
  background?: ReactNode
  /** `drawer`: lateral en escritorio y hoja inferior en móvil. */
  variant?: 'modal' | 'drawer'
}

export function Sheet({ title, onClose, children, footer, background, variant = 'modal' }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal()
  }, [])

  const layout =
    variant === 'drawer'
      ? 'mt-auto mb-0 h-[85dvh] max-h-[90dvh] w-full max-w-full sm:my-0 sm:mr-0 sm:ml-auto sm:h-dvh sm:max-h-dvh sm:w-96 rounded-t-2xl sm:rounded-none sm:rounded-l-2xl'
      : 'mt-auto mb-0 max-h-[90dvh] w-full max-w-full sm:m-auto sm:max-w-lg rounded-t-2xl sm:rounded-2xl'

  return (
    <dialog
      ref={ref}
      // React propaga `close` desde diálogos anidados: solo cuenta el propio.
      onClose={(e) => e.target === e.currentTarget && onClose()}
      aria-label={title}
      className={`${layout} flex-col overflow-hidden border border-amber-300/30 bg-zinc-900 text-zinc-100 shadow-[0_0_40px_-12px] shadow-yellow-400/50 backdrop:bg-black/60 backdrop:backdrop-blur-sm open:flex`}
    >
      {background}
      <div className="relative flex shrink-0 items-center justify-between gap-2 border-b border-amber-300/20 px-5 py-3">
        <h2 className="font-semibold text-yellow-200">{title}</h2>
        <button type="button" className="btn btn-ghost" onClick={() => ref.current?.close()}>Cerrar</button>
      </div>
      {/* `flex-auto` (base = contenido) evita que el cuerpo colapse: el diálogo no tiene alto fijo. */}
      <div className="fade-in relative flex min-h-0 flex-auto flex-col overflow-y-auto p-5">{children}</div>
      {footer && <div className="relative shrink-0 border-t border-amber-300/20 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
    </dialog>
  )
}
