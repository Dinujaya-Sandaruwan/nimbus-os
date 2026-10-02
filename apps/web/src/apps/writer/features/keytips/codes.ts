/**
 * Word's key tips: the letters to type for each control on a tab. A
 * control whose initial no other shares gets that letter alone; the
 * others get their initial and a second letter, so no tip starts
 * another and typing one never stops short at a shorter one.
 */

const CHARACTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

const letters = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Second letters to try for a label: its other words' initials, then its own letters, then any. */
function seconds(label: string): string[] {
  const initials = label
    .split(/\s+/)
    .slice(1)
    .map((word) => letters(word).charAt(0));
  return [...initials, ...Array.from(letters(label).slice(1)), ...Array.from(CHARACTERS)].filter(
    Boolean,
  );
}

/** The key tips for controls with these names, in their order. */
export function keyTipCodes(labels: readonly string[]): string[] {
  const initial = labels.map((label) => letters(label).charAt(0) || 'X');
  const count = new Map<string, number>();
  for (const letter of initial) count.set(letter, (count.get(letter) ?? 0) + 1);
  const used = new Set<string>();
  return labels.map((label, index) => {
    const first = initial[index] ?? 'X';
    if (count.get(first) === 1) return first;
    const second = seconds(label).find((letter) => !used.has(first + letter)) ?? '';
    used.add(first + second);
    return first + second;
  });
}

/** What typing `typed` does among the tips: runs one, narrows them, or nothing. */
export function matchKeyTip(
  codes: readonly string[],
  typed: string,
): { kind: 'run'; index: number } | { kind: 'narrow' } | { kind: 'none' } {
  const exact = codes.indexOf(typed);
  if (exact >= 0) return { kind: 'run', index: exact };
  return codes.some((code) => code.startsWith(typed)) ? { kind: 'narrow' } : { kind: 'none' };
}
