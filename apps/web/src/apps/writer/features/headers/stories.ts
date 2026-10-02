import { Fragment, type Node as PMNode } from 'prosemirror-model';

import type { StorySource } from '../../shared/editor/story';
import { docAttrs, paragraph, type DocAttrs } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';
import type { HeaderKind, HeaderSet, PageNumberFormat, PageSetup } from '../../shared/model/types';

/** Headers or footers: the document attribute each kind of story is kept in. */
export type Part = 'headers' | 'footers';

/** A header or footer being typed in, as the store names it: "headers:3". */
export function storyName(part: Part, page: number): string {
  return `${part}:${String(page)}`;
}

export function parseStoryName(name: string | null): { part: Part; page: number } | null {
  const match = name ? /^(headers|footers):(\d+)$/.exec(name) : null;
  return match ? { part: match[1] as Part, page: Number(match[2]) } : null;
}

/**
 * Which header or footer a page shows: the first page's own when the
 * first page is different, even pages' own when odd and even differ.
 */
export function kindOf(
  page: number,
  setup: Pick<PageSetup, 'titlePage' | 'evenAndOdd'>,
): HeaderKind {
  if (setup.titlePage && page === 1) return 'first';
  if (setup.evenAndOdd && page % 2 === 0) return 'even';
  return 'default';
}

/** What Word calls the story on the tab beside it: "First Page Header", "Odd Page Footer". */
export function storyLabel(part: Part, kind: HeaderKind, evenAndOdd: boolean): string {
  const noun = part === 'headers' ? 'Header' : 'Footer';
  if (kind === 'first') return `First Page ${noun}`;
  if (kind === 'even') return `Even Page ${noun}`;
  return evenAndOdd ? `Odd Page ${noun}` : noun;
}

/** The blocks of a header or footer, or none when the document has none of that kind. */
export function storyContent(attrs: DocAttrs, part: Part, kind: HeaderKind): Fragment | null {
  const json = attrs[part][kind];
  if (!Array.isArray(json)) return null;
  try {
    const content = Fragment.fromJSON(schema, json);
    return content.childCount ? content : null;
  } catch {
    return null;
  }
}

/**
 * A header or footer as a document of its own, to show or type in. It
 * keeps the body's styles, numbering and theme, so it looks as it will.
 */
export function storyDoc(attrs: DocAttrs, part: Part, kind: HeaderKind): PMNode {
  const content =
    storyContent(attrs, part, kind) ??
    Fragment.from(paragraph('', part === 'headers' ? 'Header' : 'Footer'));
  return schema.nodes.doc.create({ ...attrs, headers: {}, footers: {}, comments: {} }, content);
}

/** Whether a story holds nothing but one empty paragraph, as a removed header does. */
export function isEmptyStory(story: PMNode): boolean {
  const only = story.childCount === 1 ? story.firstChild : null;
  return !!only?.isTextblock && only.content.size === 0;
}

/** Headers or footers with one kind replaced, or taken away when empty. */
export function withStory(set: HeaderSet, kind: HeaderKind, story: PMNode | null): HeaderSet {
  const next: HeaderSet = Object.fromEntries(Object.entries(set).filter(([key]) => key !== kind));
  if (story && !isEmptyStory(story)) next[kind] = story.content.toJSON();
  return next;
}

/**
 * Where a header or footer is typed in apart from the body: the body's
 * document attribute for its part.
 */
export function headerSource(part: Part, kind: HeaderKind): StorySource<HeaderSet> {
  return {
    doc: (body) => storyDoc(docAttrs(body), part, kind),
    own: (body) => docAttrs(body)[part][kind],
    kept: (body) => docAttrs(body)[part],
    merge: (kept, story) => withStory(kept, kind, story),
    put: (tr, kept) => tr.setDocAttribute(part, kept),
  };
}

const ROMAN: readonly (readonly [number, string])[] = [
  [1000, 'm'],
  [900, 'cm'],
  [500, 'd'],
  [400, 'cd'],
  [100, 'c'],
  [90, 'xc'],
  [50, 'l'],
  [40, 'xl'],
  [10, 'x'],
  [9, 'ix'],
  [5, 'v'],
  [4, 'iv'],
  [1, 'i'],
];

/** A page number in the document's format: 4, iv, IV, d or D. */
export function formatPageNumber(value: number, format: PageNumberFormat): string {
  if (format === 'decimal' || value < 1) return String(value);
  if (format === 'lowerRoman' || format === 'upperRoman') {
    let rest = value;
    let out = '';
    for (const [size, digits] of ROMAN) {
      while (rest >= size) {
        out += digits;
        rest -= size;
      }
    }
    return format === 'upperRoman' ? out.toUpperCase() : out;
  }
  // Letters run a, b … z, then aa, bb …, as Word counts them.
  const letter = String.fromCharCode(97 + ((value - 1) % 26)).repeat(Math.ceil(value / 26));
  return format === 'upperLetter' ? letter.toUpperCase() : letter;
}

/** The number a page shows, counting from where the document says to start. */
export function pageNumberOf(page: number, setup: Pick<PageSetup, 'pageNumbers'>): string {
  const { format, start } = setup.pageNumbers;
  return formatPageNumber((start ?? 1) + page - 1, format);
}
