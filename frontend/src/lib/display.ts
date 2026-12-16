/** A website as it's shown: without "https://", "www." isn't removed, and without a trailing slash. */
export function websiteLabel(url: string): string {
  return url.replace(/^https?:\/\//i, '').replace(/\/$/, '')
}

/**
 * A phone number as a tel: link's address (spec 2), such as "tel:+15550102345" for "+1 (555) 010-2345".
 * The number is free text, so only the characters a phone dials are kept. Null when it has no digits,
 * such as "Ask at reception", which is then shown as plain text.
 */
export function telHref(phone: string): string | null {
  const dial = phone.replace(/[^\d+*#]/g, '')
  return /\d/.test(dial) ? `tel:${dial}` : null
}

/** The id in a record's address, or NaN when it isn't a whole number. */
export function parseId(value: string | undefined): number {
  return value && /^\d+$/.test(value) ? Number(value) : Number.NaN
}
