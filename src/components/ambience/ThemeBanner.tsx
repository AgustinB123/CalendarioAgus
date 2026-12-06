import { STRIP_FOCUS, type BannerTheme } from '../../data/banners'
import { BannerImage } from './BannerImage'

/** Franja decorativa para encabezar paneles. */
export function ThemeBanner({ theme }: { theme: BannerTheme }) {
  return (
    <div aria-hidden className="relative mb-3 h-20 overflow-hidden rounded-xl border border-amber-300/20">
      <BannerImage key={theme} theme={theme} shape="tall" opacity={0.55} focus={STRIP_FOCUS[theme]} />
      <div className="absolute inset-0 bg-linear-to-t from-zinc-900 to-transparent" />
    </div>
  )
}
