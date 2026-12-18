// Dark mode's contrast rules (spec 6, Dark mode), measured on the tokens in index.css: small text 4.5:1
// or better on every surface it can sit on, and field borders, checkbox outlines and the focus ring 3:1.

import { describe, expect, it } from 'vitest'
import indexCss from './index.css?raw'

function block(selector: string): string {
  const text = indexCss.match(new RegExp(`^${selector} \\{([\\s\\S]*?)^\\}`, 'm'))?.[1]
  if (!text) throw new Error(`index.css has no ${selector} block`)
  return text
}

function declarations(selector: string): Record<string, string> {
  const text = block(selector)
  return Object.fromEntries([...text.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1], m[2]]))
}

const brand = declarations('@theme static')
const light = declarations(':root')
const darkOnly = declarations('\\.dark')

/** A token's dark value: its own in .dark, or its light value when dark mode doesn't change it. */
function dark(token: string): string {
  const value = darkOnly[token] ?? light[token]
  if (!value) throw new Error(`index.css has no ${token}`)
  return value
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}

const SURFACES = { black: '--surface', page: '--page', Midnight: '--raised' }

function lowestOnSurfaces(token: string) {
  return Math.min(...Object.values(SURFACES).map((surface) => contrast(dark(token), dark(surface))))
}

describe('dark mode contrast', () => {
  it('the surfaces are black, the page colour and Midnight', () => {
    expect([dark('--surface'), dark('--page'), dark('--raised')]).toEqual(['#000000', '#04232e', '#073b4c'])
  })

  it.each([
    '--ink',
    '--muted-ink',
    '--sea-green-ink',
    '--marigold-ink',
    '--coral-ink',
    '--cerulean-ink',
    '--raspberry-ink',
  ])('text in %s measures 4.5:1 or better on black, the page and Midnight', (token) => {
    expect(lowestOnSurfaces(token)).toBeGreaterThanOrEqual(4.5)
  })

  it.each(['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'])(
    'text on the %s tint measures 4.5:1 or better',
    (stage) => {
      const tint = dark(`--stage-${stage}-tint`)
      expect(dark(`--stage-${stage}-ink`)).toBe(dark('--ink'))
      expect(contrast(dark('--ink'), tint)).toBeGreaterThanOrEqual(4.5)
    },
  )

  it.each(['--focus', '--field', '--control-border'])(
    '%s measures 3:1 or better on black, the page and Midnight',
    (token) => {
      expect(lowestOnSurfaces(token)).toBeGreaterThanOrEqual(3)
    },
  )

  it('text on a solid Midnight fill (strong) reads in both modes', () => {
    expect(contrast(light['--on-strong'], light['--strong'])).toBeGreaterThanOrEqual(4.5)
    expect(contrast(dark('--on-strong'), dark('--strong'))).toBeGreaterThanOrEqual(4.5)
  })

  it('raised surfaces have no edge in light mode, and a faint one in dark mode that shows on Midnight', () => {
    expect(block(':root')).toMatch(/--raised-edge: transparent;/)
    const onMidnight = contrast(dark('--raised-edge'), dark('--raised'))
    expect(onMidnight).toBeGreaterThanOrEqual(1.5)
    expect(onMidnight, 'faint, so the edge never competes with the text').toBeLessThan(3)
  })

  it("the top bar's search box: white text 7:1, and its Sea Mist icon and placeholder 4.5:1", () => {
    expect(contrast('#ffffff', brand['--color-search-fill'])).toBeGreaterThanOrEqual(7)
    expect(contrast(brand['--color-sea-mist'], brand['--color-search-fill'])).toBeGreaterThanOrEqual(4.5)
  })

  it('the pairs that stay the same still pass: Midnight on Sea Green, and white on the alert colour', () => {
    expect(contrast(brand['--color-midnight'], brand['--color-sea-green'])).toBeGreaterThanOrEqual(4.5)
    expect(contrast('#ffffff', brand['--color-alert'])).toBeGreaterThanOrEqual(4.5)
  })
})
