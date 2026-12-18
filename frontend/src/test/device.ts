// A stand-in for the device's colour scheme, which jsdom leaves out: window.matchMedia answers
// "(prefers-color-scheme: dark)" from here, and setDeviceDark() changes it as the device would, telling
// everyone listening.

const DARK = '(prefers-color-scheme: dark)'
let dark = false
const listeners = new Set<(event: MediaQueryListEvent) => void>()

function query(media: string): MediaQueryList {
  return {
    media,
    get matches() {
      return media === DARK && dark
    },
    onchange: null,
    addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
      if (media === DARK) listeners.add(listener)
    },
    removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.delete(listener)
    },
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  } as unknown as MediaQueryList
}

export function installDevice() {
  window.matchMedia = query
}

/** Sets the device to dark or light, and tells everyone listening, as a real change would. */
export function setDeviceDark(next: boolean) {
  dark = next
  listeners.forEach((listener) => listener({ matches: dark, media: DARK } as MediaQueryListEvent))
}

/** Before each test: a light device, with nobody listening. */
export function resetDevice() {
  dark = false
  listeners.clear()
}
