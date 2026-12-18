import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import indexHtml from '../../index.html?raw'
import { renderHook, act } from '@testing-library/react'
import { setDeviceDark } from '@/test/device'
import { chooseTheme, followDevice, MODE_KEY, pageMode, reloadTheme, storedTheme, useTheme } from './mode'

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
  reloadTheme()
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

  it('opens in dark mode when dark is stored, and in light mode for anything but dark or system', () => {
    localStorage.setItem(MODE_KEY, 'dark')
    expect(firstPaintMode()).toBe('dark')
    for (const value of ['light', 'Dark', 'System', 'banana', '']) {
      localStorage.setItem(MODE_KEY, value)
      expect(firstPaintMode(), JSON.stringify(value)).toBe('light')
    }
  })

  it('with system stored, opens in the mode the device is set to', () => {
    localStorage.setItem(MODE_KEY, 'system')
    expect(firstPaintMode()).toBe('light')
    setDeviceDark(true)
    expect(firstPaintMode()).toBe('dark')
  })

  it('opens in light mode when the storage can not be read', () => {
    localStorage.setItem(MODE_KEY, 'dark')
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('The operation is insecure.', 'SecurityError')
    })
    expect(firstPaintMode()).toBe('light')
  })
})

describe('storedTheme', () => {
  it('is Light when nothing is stored, and for anything but dark or system', () => {
    expect(storedTheme()).toBe('light')
    for (const value of ['light', 'Dark', 'banana', '']) {
      localStorage.setItem(MODE_KEY, value)
      expect(storedTheme(), JSON.stringify(value)).toBe('light')
    }
  })

  it('carries on a choice stored before System came, and knows System', () => {
    localStorage.setItem(MODE_KEY, 'dark')
    expect(storedTheme()).toBe('dark')
    localStorage.setItem(MODE_KEY, 'system')
    expect(storedTheme()).toBe('system')
  })

  it('is Light when the storage can not be read', () => {
    localStorage.setItem(MODE_KEY, 'dark')
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('The operation is insecure.', 'SecurityError')
    })
    expect(storedTheme()).toBe('light')
  })
})

describe('chooseTheme', () => {
  it('Dark puts the page in dark mode and stores dark; Light undoes both', () => {
    chooseTheme('dark')
    expect(root).toHaveClass('dark')
    expect(pageMode()).toBe('dark')
    expect(localStorage.getItem(MODE_KEY)).toBe('dark')

    chooseTheme('light')
    expect(root).not.toHaveClass('dark')
    expect(localStorage.getItem(MODE_KEY)).toBe('light')
  })

  it('System stores system and uses the mode the device is set to', () => {
    setDeviceDark(true)
    chooseTheme('system')
    expect(pageMode()).toBe('dark')
    expect(localStorage.getItem(MODE_KEY)).toBe('system')

    setDeviceDark(false)
    chooseTheme('system')
    expect(pageMode()).toBe('light')
  })

  it('still switches the page when the storage can not be written', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    })
    chooseTheme('dark')
    expect(pageMode()).toBe('dark')
    expect(localStorage.getItem(MODE_KEY)).toBeNull()
  })

  it('turns transitions off for the switch and back on after it', async () => {
    chooseTheme('dark')
    expect(root).toHaveClass('mode-switching')
    await twoFrames()
    expect(root).not.toHaveClass('mode-switching')
    expect(root).toHaveClass('dark')
  })

  it('leaves transitions alone when the mode stays the same', () => {
    chooseTheme('system')
    expect(root).not.toHaveClass('mode-switching')
  })
})

describe('following the device', () => {
  it('with System chosen, the page changes at once when the device does', () => {
    const stop = followDevice()
    chooseTheme('system')
    setDeviceDark(true)
    expect(pageMode()).toBe('dark')
    setDeviceDark(false)
    expect(pageMode()).toBe('light')
    stop()
  })

  it('with Light or Dark chosen, a change on the device changes nothing', () => {
    const stop = followDevice()
    chooseTheme('light')
    setDeviceDark(true)
    expect(pageMode()).toBe('light')
    chooseTheme('dark')
    setDeviceDark(false)
    expect(pageMode()).toBe('dark')
    stop()
  })

  it('with a stored System, the page follows the device from the start, before anything is chosen', () => {
    localStorage.setItem(MODE_KEY, 'system')
    reloadTheme()
    const stop = followDevice()
    setDeviceDark(true)
    expect(pageMode()).toBe('dark')
    stop()
  })
})

describe('useTheme', () => {
  it('gives the current theme, and the new one after a choice', () => {
    localStorage.setItem(MODE_KEY, 'dark')
    reloadTheme()
    const { result } = renderHook(() => useTheme())
    expect(result.current).toBe('dark')
    act(() => chooseTheme('system'))
    expect(result.current).toBe('system')
  })
})
