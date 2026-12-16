import { describe, expect, it } from 'vitest'
import { parseId, telHref, websiteLabel } from './display'

describe('websiteLabel', () => {
  it('shows a website without its scheme or a trailing slash', () => {
    expect(websiteLabel('https://brightline.com/')).toBe('brightline.com')
    expect(websiteLabel('HTTP://www.acme.com/about')).toBe('www.acme.com/about')
    expect(websiteLabel('acme.com')).toBe('acme.com')
  })
})

describe('telHref', () => {
  it('keeps only what a phone dials', () => {
    expect(telHref('+1 (555) 010-2345')).toBe('tel:+15550102345')
    expect(telHref('020 7946 0018')).toBe('tel:02079460018')
    expect(telHref('555-0100 #2')).toBe('tel:5550100#2')
  })

  it('gives no link for text with no digits', () => {
    expect(telHref('Ask at reception')).toBeNull()
    expect(telHref('')).toBeNull()
  })
})

describe('parseId', () => {
  it("reads the id in a record's address", () => {
    expect(parseId('42')).toBe(42)
  })

  it('is not a number for anything but a whole number', () => {
    for (const value of [undefined, '', 'new', '4.5', '-3', '12abc']) expect(parseId(value)).toBeNaN()
  })
})
