/** Pantalla cuando no se pudo cargar nada. */
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md place-items-center p-4">
      <div role="alert" className="panel w-full space-y-3 text-center">
        <h1 className="text-lg font-bold text-yellow-200">No pudimos cargar la agenda</h1>
        <p className="text-sm text-zinc-300">{message}</p>
        <button type="button" className="btn btn-gold" onClick={onRetry}>Reintentar</button>
      </div>
    </main>
  )
}

/** Aviso sobre los datos ya cargados. */
export function Banner({ message, onDismiss }: { message: string; onDismiss?: () => void }) {
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-yellow-300/40 bg-yellow-300/10 px-3 py-2 text-sm text-yellow-100">
      <span className="min-w-0">{message}</span>
      {onDismiss && <button type="button" className="btn btn-ghost" onClick={onDismiss}>Entendido</button>}
    </div>
  )
}
