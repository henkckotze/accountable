import { describe, expect, it } from 'vitest'
import { initials, personName } from './people'

const person = (name: string | null, email = 'maya@accountable.example') => ({ id: 'id-1', email, name })

describe('a person (sign-in.md, Names and initials)', () => {
  it('is shown by their name', () => {
    expect(personName(person('Maya Ortiz'))).toBe('Maya Ortiz')
  })

  it('is shown by their email address until they set a name', () => {
    expect(personName(person(null, 'jordan@accountable.example'))).toBe('jordan@accountable.example')
    expect(personName(person('   ', 'jordan@accountable.example'))).toBe('jordan@accountable.example')
  })

  it.each([
    ['Maya Ortiz', 'MO'],
    ['Jo', 'J'],
    ['maya de la cruz', 'MC'],
    ['  Sam   Patel  ', 'SP'],
    ['Élodie Ñúñez', 'ÉÑ'],
  ])('%s has the initials %s', (name, expected) => {
    expect(initials(person(name))).toBe(expected)
  })

  it("has the email address's first letter as an initial until a name is set", () => {
    expect(initials(person(null, 'jordan@accountable.example'))).toBe('J')
    expect(initials(person('', 'priya@accountable.example'))).toBe('P')
  })
})
