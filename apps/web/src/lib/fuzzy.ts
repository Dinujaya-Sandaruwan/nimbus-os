/**
 * Small fuzzy matcher for search fields. Scores prefer prefix and word
 * start matches over scattered subsequences; 0 means no match.
 */
export function fuzzyScore(query: string, text: string): number {
  const q = query.trim().toLowerCase();
  const t = text.toLowerCase();
  if (!q) return 1;
  if (t === q) return 1000;
  if (t.startsWith(q)) return 800 - t.length;
  const wordIndex = t.split(/[\s\-_./]+/).findIndex((word) => word.startsWith(q));
  if (wordIndex >= 0) return 600 - wordIndex * 10 - t.length;
  const index = t.indexOf(q);
  if (index >= 0) return 400 - index - t.length;

  // Subsequence match: every query character in order.
  let score = 200;
  let position = -1;
  for (const char of q) {
    const next = t.indexOf(char, position + 1);
    if (next === -1) return 0;
    score -= next - position - 1;
    position = next;
  }
  return Math.max(1, score - t.length);
}

/** Best score of a query against several texts (name, keywords, …). */
export function bestScore(query: string, texts: string[]): number {
  return Math.max(0, ...texts.map((text) => fuzzyScore(query, text)));
}
