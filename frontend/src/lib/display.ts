/** A website as it's shown: without "https://", "www." isn't removed, and without a trailing slash. */
export function websiteLabel(url: string): string {
  return url.replace(/^https?:\/\//i, '').replace(/\/$/, '')
}

/** The id in a record's address, or NaN when it isn't a whole number. */
export function parseId(value: string | undefined): number {
  return value && /^\d+$/.test(value) ? Number(value) : Number.NaN
}
