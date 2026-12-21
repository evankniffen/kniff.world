import { setTheme, useTheme } from './theme'

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const theme = useTheme()
  const destination = theme === 'dusk' ? 'daylight' : 'dusk'
  const label = destination === 'dusk' ? 'Dusk' : 'Dawn'

  return (
    <button
      className={compact ? 'theme-toggle theme-toggle--compact' : 'theme-toggle'}
      type="button"
      aria-label={`Switch to ${label}`}
      title={`Switch to ${label}`}
      onClick={() => setTheme(destination)}
    >
      {compact ? <span className="theme-disc" aria-hidden="true" /> : label}
    </button>
  )
}
