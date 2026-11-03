/** Finding and ordering films, apart from the page so that it can be tested. */

/** Whether every word searched for is somewhere in the text, in any case. */
export function matchesSearch(text: string, query: string): boolean {
  const haystack = text.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}
