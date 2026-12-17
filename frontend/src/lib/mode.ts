// Light and dark mode (spec 6, Dark mode). The mode is a `dark` class on <html>, which switches every
// colour token in index.css at once. The choice is kept in local storage. The script in index.html reads
// it and sets the class before the first paint (it runs before any of the app loads, so it can't share
// this code), and the mode button changes both here.

export type Mode = 'light' | 'dark'

/** The local storage key, which the script in index.html reads too. */
export const MODE_KEY = 'accountable-mode'

/** The mode the page is in, from the class on <html>. */
export function pageMode(): Mode {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

/**
 * Switches the whole page and keeps the choice. Transitions are off until two frames have been drawn,
 * so the new colours are drawn at once instead of fading in one control at a time.
 */
export function switchMode(mode: Mode) {
  const root = document.documentElement
  root.classList.add('mode-switching')
  root.classList.toggle('dark', mode === 'dark')
  try {
    localStorage.setItem(MODE_KEY, mode)
  } catch {
    // The storage can't be written, so the choice lasts only until the page is reloaded.
  }
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('mode-switching')))
}
