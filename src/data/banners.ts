export type BannerTheme = 'sistemas-datos' | 'voley' | 'ajedrez'

export const BANNER_THEMES: BannerTheme[] = ['sistemas-datos', 'voley', 'ajedrez']

const BY_CATEGORY: Record<string, BannerTheme> = {
  'work-study': 'sistemas-datos',
  projects: 'sistemas-datos',
  sport: 'voley',
  personal: 'ajedrez',
}

/** `null` = sin tema propio («Todas» y categorías nuevas): se rotan las tres. */
export const themeOfCategory = (categoryId: string | null) =>
  categoryId === null ? null : (BY_CATEGORY[categoryId] ?? null)

/** Altura de la imagen vertical que se muestra en las franjas angostas. */
export const STRIP_FOCUS: Record<BannerTheme, string> = {
  'sistemas-datos': '50% 50%',
  voley: '50% 36%',
  ajedrez: '50% 64%',
}

// Copias livianas de los originales de `public/images/banners/`.
const BASE = '/images/banners/optimized'
export const wideBanner = (theme: BannerTheme) => `${BASE}/${theme}.jpg`
export const tallBanner = (theme: BannerTheme) => `${BASE}/${theme}-vertical.jpg`
