// Every colour lives in index.css, as a token with a light and a dark value (spec 7, Colours and modes).
// Every other file names tokens, so this lists whatever breaks that, by file and line.

import { describe, expect, it } from 'vitest'
import indexCss from './index.css?raw'

const files: Record<string, string> = {
  ...import.meta.glob<string>(['./**/*.{ts,tsx}', '!./**/*.test.{ts,tsx}', '!./test/**'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob<string>('../index.html', { query: '?raw', import: 'default', eager: true }),
}

const PALETTE =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose'

const RULES = [
  // Not after a letter or &, so an HTML entity such as &#123; isn't taken for a colour.
  { name: 'a hex colour', pattern: /(?<![\w&])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi },
  { name: 'a colour function', pattern: /(?<![a-z])(?:rgba?|hsla?|oklch)\(/gi },
  // A class such as dark:bg-black; an object key such as `dark: true` is followed by a space.
  { name: 'a dark: class', pattern: /(?<![\w-])dark:(?=[\w[])/g },
  // White text stays white in both modes, and a see-through white such as bg-white/8 sits on the fixed top bar.
  {
    name: 'a white or black fill',
    pattern: /(?<![\w-])(?:bg|border|ring|outline|fill|stroke|divide)-(?:white|black)(?![\w/-])/g,
  },
  {
    name: "a colour from Tailwind's palette",
    pattern: new RegExp(
      `(?<![\\w-])(?:bg|text|border|ring|outline|fill|stroke|divide|from|via|to|shadow|decoration|accent|caret|placeholder)-(?:${PALETTE})-\\d{2,3}\\b`,
      'g',
    ),
  },
]

function findings(pattern: RegExp, text: string): string[] {
  return text.split('\n').flatMap((line, i) => [...line.matchAll(pattern)].map((match) => `${i + 1}: ${match[0]}`))
}

function everywhere(pattern: RegExp): string[] {
  return Object.entries(files).flatMap(([file, text]) => findings(pattern, text).map((found) => `${file}:${found}`))
}

describe('colours live only in index.css', () => {
  it('reads the app files and index.html', () => {
    expect(Object.keys(files)).toEqual(expect.arrayContaining(['./main.tsx', './lib/deals.ts', '../index.html']))
  })

  it.each(RULES)('no file holds $name', ({ pattern }) => {
    expect(everywhere(pattern)).toEqual([])
  })

  it('every variable the code names is defined in index.css, or set by the file itself', () => {
    const defined = new Set([...indexCss.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]))
    const missing = Object.entries(files).flatMap(([file, text]) => {
      const setHere = new Set([...text.matchAll(/['"](--[\w-]+)['"]\s*:/g)].map((match) => match[1]))
      return findings(/var\((--[\w-]+)/g, text)
        .filter((found) => {
          const name = found.slice(found.indexOf('var(') + 4)
          return !defined.has(name) && !setHere.has(name)
        })
        .map((found) => `${file}:${found}`)
    })
    expect(missing).toEqual([])
  })

  it('catches each kind of stray colour, and leaves alone what only looks like one', () => {
    const caught = (text: string) => RULES.filter(({ pattern }) => findings(pattern, text).length > 0).length
    for (const stray of [
      "'#fff'",
      'bg-[#e3eaec]',
      'shadow-[0_1px_2px_rgba(7,59,76,0.12)]',
      'dark:hover:text-ink',
      'bg-white',
      'border-black',
      'text-gray-200',
    ]) {
      expect(caught(stray), stray).toBe(1)
    }
    for (const fine of [
      'text-white',
      'hover:bg-white/8',
      'url(#gradient)',
      '&#123;',
      "{ dark: 'Switch to light mode' }",
      'bg-surface',
    ]) {
      expect(caught(fine), fine).toBe(0)
    }
  })
})
