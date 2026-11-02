/**
 * Print's Pages box, as Word reads it: page numbers and ranges between
 * commas, such as "1-3, 5, 8-", counted from 1.
 */

/** The pages `text` names, from 0, in order and each once; null when it names none, or isn't a range. */
export function parsePageRange(text: string, count: number): number[] | null {
  const parts = text.split(/[,;]/).map((part) => part.trim());
  if (!parts.some(Boolean)) return null;
  const pages = new Set<number>();
  for (const part of parts) {
    if (!part) continue;
    const match = /^(\d+)?\s*(?:(-)\s*(\d+)?)?$/.exec(part);
    if (!match?.[0] || (!match[1] && !match[3])) return null;
    const from = match[1] ? Number(match[1]) : 1;
    const to = match[2] ? (match[3] ? Number(match[3]) : count) : from;
    if (from < 1 || to < from) return null;
    for (let page = from; page <= Math.min(to, count); page++) pages.add(page - 1);
  }
  const sorted = [...pages].sort((a, b) => a - b);
  return sorted.length ? sorted : null;
}
