/** A pasted feed address, or null when the text is a search. */
export function feedAddress(text: string): string | null {
  const trimmed = text.trim();
  if (/\s/.test(trimmed)) return null;
  const withScheme = /^(https?|feed|itpc|podcast):\/\//i.test(trimmed)
    ? trimmed.replace(/^(feed|itpc|podcast):\/\//i, 'https://')
    : /^[\w-]+(\.[\w-]+)+\/\S*/.test(trimmed)
      ? `https://${trimmed}`
      : null;
  if (!withScheme) return null;
  try {
    const url = new URL(withScheme);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}
