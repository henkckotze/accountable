import { describe, expect, it } from 'vitest'
import { telHref } from './display'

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
