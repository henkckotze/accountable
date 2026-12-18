// Light and dark mode (visual-design.md, Dark mode). The mode is a `dark` class on <html>, which switches
// every colour token in index.css at once. The theme chooses it: Light, Dark, or System, which follows the
// device. The choice is kept in local storage. The script in index.html reads it and sets the class before
// the first paint (it runs before any of the app loads, so it can't share this code), and your menu
// changes both here.

import { useSyncExternalStore } from 'react'

export type Mode = 'light' | 'dark'
export type Theme = Mode | 'system'

export const THEMES: readonly Theme[] = ['light', 'dark', 'system']

/** The local storage key, which the script in index.html reads too. */
export const MODE_KEY = 'accountable-mode'

const DEVICE_DARK = '(prefers-color-scheme: dark)'

/** The mode the page is in, from the class on <html>. */
export function pageMode(): Mode {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

/** The theme that's stored: Light when nothing else is, or when the storage can't be read. */
export function storedTheme(): Theme {
  try {
    const stored = localStorage.getItem(MODE_KEY)
    return stored === 'dark' || stored === 'system' ? stored : 'light'
  } catch {
    return 'light'
  }
}

function deviceIsDark(): boolean {
  return window.matchMedia(DEVICE_DARK).matches
}

/**
 * Puts the page in a mode. Transitions are off until two frames have been drawn, so the new colours are
 * drawn at once instead of fading in one control at a time.
 */
function showMode(mode: Mode) {
  const root = document.documentElement
  if (pageMode() === mode) return
  root.classList.add('mode-switching')
  root.classList.toggle('dark', mode === 'dark')
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('mode-switching')))
}

// The theme this tab is in. It starts from storage, as the script in index.html did, and only a choice in
// this tab changes it: another tab's choice shows here once this one is reloaded.
let theme: Theme = storedTheme()
const listeners = new Set<() => void>()

function onDeviceChange() {
  if (theme === 'system') showMode(deviceIsDark() ? 'dark' : 'light')
}

/**
 * Follows the device's setting while the theme is System, so the page changes when it does, the sign-in
 * screen included. main.tsx calls it once. It gives back a function that stops following, for tests.
 */
export function followDevice(): () => void {
  const query = window.matchMedia(DEVICE_DARK)
  query.addEventListener('change', onDeviceChange)
  return () => query.removeEventListener('change', onDeviceChange)
}

/** Switches the whole page to a theme and keeps the choice. */
export function chooseTheme(next: Theme) {
  theme = next
  showMode(next === 'system' ? (deviceIsDark() ? 'dark' : 'light') : next)
  try {
    localStorage.setItem(MODE_KEY, next)
  } catch {
    // The storage can't be written, so the choice lasts only until the page is reloaded.
  }
  listeners.forEach((listener) => listener())
}

/** The current theme, for the tick in your menu. */
export function useTheme(): Theme {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => theme,
  )
}

/** For tests: starts again from what's stored, as a reload would. */
export function reloadTheme() {
  theme = storedTheme()
}
