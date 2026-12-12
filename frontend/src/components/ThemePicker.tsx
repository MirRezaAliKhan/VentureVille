import { useEffect, useRef, useState } from 'react'
import { Check, Palette } from 'lucide-react'
import { THEMES, themeById, type ThemeId, type ThemeOption } from '../theme'

function Swatch({ option }: { option: ThemeOption }) {
  const [bg, accent, sidebar] = option.swatch
  return (
    <span className="theme-swatch" aria-hidden="true">
      <i style={{ background: sidebar }} />
      <i style={{ background: bg }} />
      <i style={{ background: accent }} />
    </span>
  )
}

export function ThemeGrid({ theme, onChange }: { theme: ThemeId; onChange: (id: ThemeId) => void }) {
  return (
    <div className="theme-grid" role="radiogroup" aria-label="Color theme">
      {THEMES.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={theme === option.id}
          className={theme === option.id ? 'theme-card active' : 'theme-card'}
          onClick={() => onChange(option.id)}
        >
          <Swatch option={option} />
          <span>
            <b>{option.label}</b>
            <small>{option.description}</small>
          </span>
          {theme === option.id && <Check className="theme-check" />}
        </button>
      ))}
    </div>
  )
}

export function ThemePicker({
  theme,
  onChange,
  variant = 'sidebar',
}: {
  theme: ThemeId
  onChange: (id: ThemeId) => void
  variant?: 'sidebar' | 'icon'
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const current = themeById(theme)

  return (
    <div className={`theme-picker theme-picker-${variant}`} ref={rootRef}>
      <button
        type="button"
        className={variant === 'icon' ? 'icon-button' : undefined}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`Change theme (current: ${current.label})`}
      >
        <Palette />
        {variant === 'sidebar' && <>Theme: {current.label}</>}
      </button>
      {open && (
        <div className="theme-popover" role="dialog" aria-label="Choose a theme">
          <ThemeGrid
            theme={theme}
            onChange={(id) => {
              onChange(id)
              setOpen(false)
            }}
          />
        </div>
      )}
    </div>
  )
}
