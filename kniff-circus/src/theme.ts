import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { parseTheme, themeStorageKey, type Theme } from './themePreference'
import './theme.css'

const root = document.documentElement
const changes = new EventTarget()
let transition: ViewTransition | undefined
let request = 0

function readTheme(): Theme {
  return parseTheme(root.getAttribute('data-theme'))
}

function applyTheme(theme: Theme) {
  if (theme === readTheme()) return
  root.dataset.theme = theme
  changes.dispatchEvent(new Event('change'))
}

function cancelTransition() {
  transition?.skipTransition()
  transition = undefined
  delete root.dataset.themeSweep
  delete root.dataset.themeSweepRunning
}

function syncTheme(theme: Theme) {
  request++
  cancelTransition()
  applyTheme(theme)
}

window.addEventListener('storage', event => {
  if (event.key === themeStorageKey || event.key === null) syncTheme(parseTheme(event.newValue))
})
window.addEventListener('pageshow', event => {
  if (!event.persisted) return
  try {
    const stored = parseTheme(localStorage.getItem(themeStorageKey))
    if (stored !== readTheme()) syncTheme(stored)
  } catch { /* Use the page's theme when browser storage is unavailable. */ }
})

function subscribe(callback: () => void) {
  changes.addEventListener('change', callback)
  return () => changes.removeEventListener('change', callback)
}

export function useTheme() {
  return useSyncExternalStore(subscribe, readTheme)
}

export function setTheme(theme: Theme) {
  if (theme === readTheme() && !transition) return
  const selection = ++request
  try {
    localStorage.setItem(themeStorageKey, theme)
  } catch { /* The current page still works when browser storage is unavailable. */ }
  cancelTransition()

  const staticTheme = window.matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)').matches
  if (staticTheme || theme === readTheme() || typeof document.startViewTransition !== 'function') {
    applyTheme(theme)
    return
  }

  root.dataset.themeSweep = theme
  transition = document.startViewTransition(() => {
    if (selection === request) flushSync(() => applyTheme(theme))
  })
  const finish = () => {
    if (selection !== request) return
    transition = undefined
    delete root.dataset.themeSweep
    delete root.dataset.themeSweepRunning
  }
  void transition.ready.then(() => {
    if (selection === request) root.dataset.themeSweepRunning = ''
  }, () => { /* A newer selection can skip the snapshot. */ })
  void transition.finished.then(finish, finish)
}
