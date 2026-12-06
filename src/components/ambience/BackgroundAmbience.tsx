import { useState } from 'react'
import { BANNER_THEMES, type BannerTheme } from '../../data/banners'
import { BannerImage } from './BannerImage'

/** Fondo fijo con fundido entre temas. Cada imagen se descarga recién cuando le toca. */
export function BackgroundAmbience({ theme }: { theme: BannerTheme }) {
  const [seen, setSeen] = useState([theme])
  if (!seen.includes(theme)) setSeen([...seen, theme])

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {BANNER_THEMES.filter((t) => seen.includes(t)).map((t) => (
        <BannerImage key={t} theme={t} shape="responsive" opacity={t === theme ? 0.28 : 0} />
      ))}
      <div className="absolute inset-0 bg-linear-to-b from-zinc-950/70 via-zinc-950/40 to-zinc-950/90" />
    </div>
  )
}
