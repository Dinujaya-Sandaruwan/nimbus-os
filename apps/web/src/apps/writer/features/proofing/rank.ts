/**
 * Damerau-Levenshtein distance (optimal string alignment), so swapping two
 * letters, the commonest typo of all, counts as one slip and not two.
 */
export function editDistance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  const at = (i: number, j: number) => rows[i]?.[j] ?? 0;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const swap = a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const row = rows[i];
      if (!row) continue;
      row[j] = Math.min(
        at(i - 1, j) + 1,
        at(i, j - 1) + 1,
        at(i - 1, j - 1) + cost,
        swap ? at(i - 2, j - 2) + 1 : Infinity,
      );
    }
  }
  return at(a.length, b.length);
}

/**
 * The speller's suggestions, likeliest first. Hunspell's own order only
 * follows its dictionary, which offers "prods" for "wrods" ahead of "words".
 * Between equally close words the same letters rearranged goes first, then
 * the same first letter; otherwise the speller's order stands.
 */
const letters = (word: string) => Array.from(word).sort().join('');

export function rankSuggestions(word: string, suggestions: readonly string[]): string[] {
  const typed = word.toLowerCase();
  const score = (suggestion: string) => {
    const lower = suggestion.toLowerCase();
    const rearranged = letters(lower) === letters(typed);
    return editDistance(typed, lower) * 4 - (rearranged ? 2 : 0) + (lower.startsWith(typed.charAt(0)) ? 0 : 1);
  };
  return suggestions
    .map((suggestion, index) => ({ suggestion, index, score: score(suggestion) }))
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .map(({ suggestion }) => suggestion);
}
