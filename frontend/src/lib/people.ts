// How a person is shown (sign-in.md, Names and initials).

import type { Person } from './types'

/** Their name, or their email address until they set one. */
export function personName(person: Person): string {
  return person.name?.trim() || person.email
}

/** The first letters of the first and last words of their name, such as "MO" for Maya Ortiz and "J" for
 * Jo, or the first letter of their email address until they set a name. */
export function initials(person: Person): string {
  const words = person.name?.trim().split(/\s+/).filter(Boolean) ?? []
  const letters = words.length === 0 ? [person.email] : words.length === 1 ? words : [words[0], words.at(-1)!]
  return letters.map((word) => Array.from(word)[0].toUpperCase()).join('')
}
