import type { Text } from '@codemirror/state';

import { headingKey } from '../../shared/markdown/blocks';
import type { NoteTarget } from '../../shared/types';

const HEADING = /^ {0,3}#{1,6}[ \t]+(.*?)[ \t]*#*[ \t]*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/** Whether a line reads as a heading, so a jump to it sends it to the top of the view. */
export const isHeadingLine = (text: string) => HEADING.test(text);

/** Where some words are in a line, to select rather than just landing at its start. */
export function wordsInLine(line: string, words: string | undefined): [number, number] | null {
  if (!words) return null;
  const at = line.toLowerCase().indexOf(words.toLowerCase());
  return at === -1 ? null : [at, at + words.length];
}

/** The 0-based line a link or search result is asking for, or null if it's no longer there. */
export function targetLine(doc: Text, target: NoteTarget): number | null {
  if (target.heading) {
    const key = headingKey(target.heading);
    let fence: string | null = null;
    for (let number = 1; number <= doc.lines; number++) {
      const { text } = doc.line(number);
      const opening = FENCE.exec(text)?.[1];
      if (opening) {
        if (!fence) fence = opening.charAt(0);
        else if (opening.startsWith(fence)) fence = null;
      } else if (!fence) {
        const words = HEADING.exec(text)?.[1];
        if (words !== undefined && headingKey(words) === key) return number - 1;
      }
    }
    return null;
  }
  if (target.block) {
    const marker = new RegExp(`[ \\t]\\^${target.block.replace(/[^A-Za-z0-9-]/g, '')}[ \\t]*$`);
    for (let number = 1; number <= doc.lines; number++) {
      if (marker.test(doc.line(number).text)) return number - 1;
    }
    return null;
  }
  if (target.line === undefined) return null;
  return Math.min(Math.max(0, target.line), doc.lines - 1);
}
