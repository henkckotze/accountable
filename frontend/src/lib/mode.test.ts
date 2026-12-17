import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import indexHtml from '../../index.html?raw'
import { MODE_KEY, pageMode, switchMode } from './mode'

const root = document.documentElement

/** Runs the script in index.html that sets the mode before the first paint, and gives the mode it set. */
function firstPaintMode() {
  const script = indexHtml.match(/<script>([\s\S]*?)<\/script>/)?.[1]
  if (!script) throw new Error('index.html has no inline script')
  root.className = ''
  new Function(script)()
  return pageMode()
}

function twoFrames() {
  return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
}

beforeEach(() => {
  localStorage.clear()
  root.className = ''
  vi.spyOn(console, 'error')
  vi.spyOn(console, 'warn')
})

afterEach(() => {
  expect(console.error).not.toHaveBeenCalled()
  expect(console.warn).not.toHaveBeenCalled()
  vi.restoreAllMocks()
})

describe('the script in index.html, before the first paint', () => {
  it('opens in light mode when nothing is stored', () => {
    expect(firstPaintMode()).toBe('light')
  })

  it('opens in dark mode only when dark is stored', () => {
    localStorage.setItem(MODE_KEY, 'dark')
    expect(firstPaintMode()).toBe('dark')
    for (const value of ['light', 'Dark', 'banana', '']) {
      localStorage.setItem(MODE_KEY, value)
      expect(firstPaintMode(), JSON.stringify(value)).toBe('light')
    }
  })

  it('opens in light mode when the storage can not be read', () => {
    localStorage.setItem(MODE_KEY, 'dark')
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('The operation is insecure.', 'SecurityError')
    })
    expect(firstPaintMode()).toBe('light')
  })
})

describe('switchMode', () => {
  it('switching to dark puts the page in dark mode and stores dark; switching to light undoes both', () => {
    switchMode('dark')
    expect(root).toHaveClass('dark')
    expect(pageMode()).toBe('dark')
    expect(localStorage.getItem(MODE_KEY)).toBe('dark')

    switchMode('light')
    expect(root).not.toHaveClass('dark')
    expect(pageMode()).toBe('light')
    expect(localStorage.getItem(MODE_KEY)).toBe('light')
  })

  it('still switches the page when the storage can not be written', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    })
    switchMode('dark')
    expect(pageMode()).toBe('dark')
    expect(localStorage.getItem(MODE_KEY)).toBeNull()
  })

  it('turns transitions off for the switch and back on after it', async () => {
    switchMode('dark')
    expect(root).toHaveClass('mode-switching')
    await twoFrames()
    expect(root).not.toHaveClass('mode-switching')
    expect(root).toHaveClass('dark')
  })
})
