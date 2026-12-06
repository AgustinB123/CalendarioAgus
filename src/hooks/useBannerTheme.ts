import { useEffect, useState } from 'react'
import { BANNER_THEMES, themeOfCategory, type BannerTheme } from '../data/banners'
import { useMediaQuery } from './useMediaQuery'

const ROTATION_MS = 12_000

export function useBannerTheme(categoryId: string | null): BannerTheme {
  const fixed = themeOfCategory(categoryId)
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (fixed || reducedMotion) return
    const timer = setInterval(() => setIndex((i) => (i + 1) % BANNER_THEMES.length), ROTATION_MS)
    return () => clearInterval(timer)
  }, [fixed, reducedMotion])

  return fixed ?? BANNER_THEMES[index]!
}
