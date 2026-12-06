import { useState } from 'react'

interface AvatarProps {
  src: string | null
  /** Muestra el anillo luminoso animado del modo admin. */
  glowing?: boolean
}

export function Avatar({ src, glowing = false }: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  return (
    <span className="relative grid size-12 shrink-0 place-items-center sm:size-14">
      {glowing && <span aria-hidden className="avatar-ring absolute inset-0 rounded-full" />}
      <span className="relative grid size-11 place-items-center overflow-hidden rounded-full border-2 border-yellow-300 bg-linear-to-br from-amber-300 via-amber-600 to-zinc-900 text-base font-bold text-white shadow-[0_0_14px_-3px] shadow-yellow-400/80 sm:size-13 sm:text-lg">
        {src && src !== failedSrc ? (
          <img src={src} alt="Agustín Brites" className="size-full object-cover object-[50%_20%]" onError={() => setFailedSrc(src)} />
        ) : (
          <span role="img" aria-label="Agustín Brites">AB</span>
        )}
      </span>
    </span>
  )
}
