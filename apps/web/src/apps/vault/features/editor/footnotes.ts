import type { Text } from '@codemirror/state';

const DEFINITION = /^ {0,3}\[\^([^\]\s]+)\]:/;
const FENCE = /^ {0,3}(?:`{3,}|~{3,})/;

const known = new WeakMap<Text, ReadonlyMap<string, number>>();

/** Each definition's number, in the order they're written, as the reader numbers them. */
export function footnoteNumbersOf(doc: Text): ReadonlyMap<string, number> {
  const held = known.get(doc);
  if (held) return held;
  const numbers = new Map<string, number>();
  let fenced = false;
  for (const line of doc.iterLines()) {
    if (FENCE.test(line)) fenced = !fenced;
    const id = fenced ? null : DEFINITION.exec(line)?.[1];
    if (id && !numbers.has(id)) numbers.set(id, numbers.size + 1);
  }
  known.set(doc, numbers);
  return numbers;
}
