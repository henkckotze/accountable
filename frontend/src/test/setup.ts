import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach } from 'vitest'
import { installDevice, resetDevice } from './device'
import { signInForTest } from './session'

// A message whose button was clicked, such as Undo, leaves 200 ms later, on a Sonner timer that unmounting
// doesn't cancel. If the test file ended sooner, that timer would fire after its window had gone and fail
// the run, so a test that leaves a message closing waits it out.
const MESSAGE_LEAVES_MS = 200

beforeEach(() => {
  signInForTest()
  resetDevice()
})
afterEach(async () => {
  const closing = document.querySelector('[data-sonner-toast][data-removed="true"]') !== null
  cleanup()
  if (closing) await new Promise((resolve) => setTimeout(resolve, MESSAGE_LEAVES_MS))
})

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
