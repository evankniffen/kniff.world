export const themeStorageKey = 'kniff-world-light'

export type Theme = 'daylight' | 'dusk'

export function parseTheme(value: string | null): Theme {
  return value === 'dusk' ? 'dusk' : 'daylight'
}
