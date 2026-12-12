export type ThemeId =
  | 'light'
  | 'dark'
  | 'ocean'
  | 'sunset'
  | 'lavender'
  | 'midnight'
  | 'graphite'
  | 'contrast'

export interface ThemeOption {
  id: ThemeId
  label: string
  description: string
  mode: 'light' | 'dark'
  swatch: [bg: string, accent: string, sidebar: string]
}

export const THEMES: ThemeOption[] = [
  { id: 'light', label: 'Mint', description: 'Default fresh green', mode: 'light', swatch: ['#f4f7f5', '#0c8b69', '#0c2529'] },
  { id: 'dark', label: 'Forest Night', description: 'Deep teal dark mode', mode: 'dark', swatch: ['#0a1619', '#0c8b69', '#071114'] },
  { id: 'ocean', label: 'Ocean', description: 'Calm blue', mode: 'light', swatch: ['#f2f6fb', '#1f6fd1', '#0d2340'] },
  { id: 'sunset', label: 'Sunset', description: 'Warm coral', mode: 'light', swatch: ['#fdf6f1', '#d9572b', '#3a1d14'] },
  { id: 'lavender', label: 'Lavender', description: 'Soft violet', mode: 'light', swatch: ['#f6f4fc', '#6a4fd6', '#221a45'] },
  { id: 'midnight', label: 'Midnight', description: 'Indigo dark mode', mode: 'dark', swatch: ['#0b0d1a', '#7c6cff', '#070812'] },
  { id: 'graphite', label: 'Graphite', description: 'Neutral dark with gold', mode: 'dark', swatch: ['#121212', '#e0a526', '#0a0a0b'] },
  { id: 'contrast', label: 'High Contrast', description: 'Maximum legibility', mode: 'light', swatch: ['#ffffff', '#005c3c', '#000000'] },
]

const STORAGE_KEY = 'firstrupee_theme'

function isThemeId(value: unknown): value is ThemeId {
  return THEMES.some((t) => t.id === value)
}

export function loadTheme(): ThemeId {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (isThemeId(stored)) return stored
  } catch {
    // Storage unavailable; fall through to system preference
  }
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

export function applyTheme(theme: ThemeId): void {
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // Ignore storage errors
  }
}

export function themeById(id: ThemeId): ThemeOption {
  return THEMES.find((t) => t.id === id) ?? THEMES[0]
}
