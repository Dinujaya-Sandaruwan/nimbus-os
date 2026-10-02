import { kid, kids, textOf } from '../../../shared/ooxml/xml';

/**
 * The text of a string item (`<si>`, or an inline string's `<is>`): its
 * `<t>`, or its rich-text runs' joined together. Formatting within the
 * text isn't kept yet, nor the phonetic guide (`<rPh>`) East Asian files
 * carry.
 */
export function richText(item: Element | undefined): string {
  if (!item) return '';
  const plain = kid(item, 't');
  if (plain) return textOf(plain);
  let out = '';
  for (const run of kids(item, 'r')) out += textOf(kid(run, 't'));
  return out;
}

/** `sharedStrings.xml`'s strings, by index. */
export function readSharedStrings(doc: Document | null): string[] {
  return kids(doc?.documentElement, 'si').map(richText);
}
