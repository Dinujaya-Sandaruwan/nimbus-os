/**
 * Fuzzy matching for the quick switcher: the letters of the query, in order,
 * anywhere in the text, with a better score for runs of letters, word starts
 * and a short text. Returns where the letters fell, for highlighting.
 */

export interface FuzzyMatch {
  score: number;
  positions: number[];
}

const isBoundary = (char: string | undefined) => char === undefined || /[\s/_\-.]/.test(char);

/** Whether these letters still appear in order, starting after `from`. */
function stillFits(hay: string, letters: readonly string[], from: number): boolean {
  let at = from;
  for (const letter of letters) {
    at = hay.indexOf(letter, at + 1);
    if (at === -1) return false;
  }
  return true;
}

export function fuzzyMatch(query: string, text: string): FuzzyMatch | null {
  const needle = query.toLowerCase().replace(/\s+/g, '');
  if (!needle) return { score: 0, positions: [] };
  const hay = text.toLowerCase();
  const positions: number[] = [];
  let score = 0;
  let at = -1;
  let run = 0;

  const letters = Array.from(needle);
  for (const [place, char] of letters.entries()) {
    let next = hay.indexOf(char, at + 1);
    if (next === -1) return null;
    // Prefer a word start nearby to the first loose hit, unless that would use up
    // the text the remaining letters need ("new" in "My New Note" isn't after "Note").
    const lookahead = hay.slice(next, next + 40);
    for (let i = 1; i < lookahead.length; i++) {
      if (
        lookahead[i] === char &&
        isBoundary(hay[next + i - 1]) &&
        next !== at + 1 &&
        stillFits(hay, letters.slice(place + 1), next + i)
      ) {
        next += i;
        break;
      }
    }
    const adjacent = next === at + 1;
    run = adjacent ? run + 1 : 0;
    score += 1 + run * 4;
    if (isBoundary(hay[next - 1])) score += 6;
    if (next === 0) score += 4;
    if (!adjacent && at >= 0) score -= Math.min(next - at - 1, 12) * 0.25;
    positions.push(next);
    at = next;
  }
  if (hay === needle) score += 40;
  else if (hay.startsWith(needle)) score += 16;
  return { score: score - text.length * 0.02, positions };
}
