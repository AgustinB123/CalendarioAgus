import { useState } from 'react'
import { tallBanner, wideBanner, type BannerTheme } from '../../data/banners'

interface BannerImageProps {
  theme: BannerTheme
  /** `responsive`: horizontal en escritorio y vertical en celular. */
  shape: 'responsive' | 'tall'
  className?: string
  /** Opacidad una vez cargada. */
  opacity: number
  /** Valor de `object-position`. */
  focus?: string
}

/** Imagen decorativa: aparece al cargar y, si falta, simplemente no se muestra. */
export function BannerImage({ theme, shape, className = '', opacity, focus }: BannerImageProps) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  if (status === 'failed') return null
  return (
    <picture>
      {shape === 'responsive' && <source media="(min-width: 768px)" srcSet={wideBanner(theme)} />}
      <img src={tallBanner(theme)} alt="" aria-hidden loading="lazy" decoding="async" data-banner={theme}
        onLoad={() => setStatus('ready')} onError={() => setStatus('failed')}
        className={`pointer-events-none absolute inset-0 size-full object-cover transition-opacity duration-1000 ${className}`}
        style={{ opacity: status === 'ready' ? opacity : 0, objectPosition: focus }} />
    </picture>
  )
}
