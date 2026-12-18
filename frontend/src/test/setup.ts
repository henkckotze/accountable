import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach } from 'vitest'
import { installDevice, resetDevice } from './device'
import { signInForTest } from './session'

beforeEach(() => {
  signInForTest()
  resetDevice()
})
afterEach(() => cleanup())

// jsdom leaves out a few browser features that cmdk, Radix and Recharts use.
class ResizeObserverStandIn {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStandIn as unknown as typeof ResizeObserver
Element.prototype.scrollIntoView ??= function scrollIntoView() {}
Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
installDevice()
