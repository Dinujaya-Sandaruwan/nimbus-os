import type { Node as PMNode } from 'prosemirror-model';
import { TextSelection, type Command } from 'prosemirror-state';

import { docAttrs } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';
import type { ParaProps } from '../../shared/model/types';

/**
 * Insert ▸ Cover Page: a first page for a report, as ordinary paragraphs
 * so it can be edited like the rest, with its title selected to type over.
 */

interface CoverText {
  title: string;
  subtitle: string;
  author: string;
  date: string;
}

const line = (text: string, style: string, props: ParaProps, color?: string) =>
  schema.nodes.paragraph.create(
    { style, props },
    schema.text(text, color ? [schema.marks.color.create({ value: color })] : []),
  );

const filled = (value: string | undefined, otherwise: string) => (value?.length ? value : otherwise);

const NAVY = '#1f3864';
const WHITE = '#ffffff';

export const COVER_PAGES = [
  {
    id: 'classic',
    label: 'Classic',
    build: ({ title, subtitle, author, date }: CoverText): PMNode[] => [
      line(title, 'Title', { align: 'center', spaceBefore: 190, spaceAfter: 8 }),
      line(subtitle, 'Subtitle', { align: 'center' }),
      line(author, 'Normal', { align: 'center', spaceBefore: 300, spaceAfter: 0 }),
      line(date, 'Normal', { align: 'center' }),
    ],
  },
  {
    id: 'rule',
    label: 'Ruled',
    build: ({ title, subtitle, author, date }: CoverText): PMNode[] => [
      line(title, 'Title', {
        spaceBefore: 150,
        spaceAfter: 10,
        borders: { bottom: { style: 'single', width: 2.25, color: NAVY, space: 8 } },
      }),
      line(subtitle, 'Subtitle', {}),
      line(author, 'Normal', { align: 'right', spaceBefore: 340, spaceAfter: 0 }),
      line(date, 'Normal', { align: 'right' }),
    ],
  },
  {
    id: 'band',
    label: 'Banded',
    build: ({ title, subtitle, author, date }: CoverText): PMNode[] => [
      line(title, 'Title', { spaceBefore: 170, spaceAfter: 0, shading: NAVY }, WHITE),
      line(subtitle, 'Subtitle', { spaceAfter: 18, shading: NAVY }, WHITE),
      line(author, 'Normal', { spaceAfter: 0 }),
      line(date, 'Normal', {}),
    ],
  },
] as const;

export type CoverPageId = (typeof COVER_PAGES)[number]['id'];

/** Puts the cover page first, whatever the cursor is doing, its title selected. */
export function insertCoverPage(id: CoverPageId): Command {
  return (state, dispatch) => {
    const design = COVER_PAGES.find((page) => page.id === id);
    if (!design) return false;
    if (dispatch) {
      const { properties } = docAttrs(state.doc);
      const nodes = design.build({
        title: filled(properties.title, 'Document title'),
        subtitle: filled(properties.subject, 'Document subtitle'),
        author: filled(properties.creator, 'Author name'),
        date: new Date().toLocaleDateString(undefined, { dateStyle: 'long' }),
      });
      const tr = state.tr.insert(0, [...nodes, schema.nodes.page_break.create()]);
      const title = nodes[0]?.content.size ?? 0;
      const selection = TextSelection.create(tr.doc, 1, 1 + title);
      dispatch(tr.setSelection(selection).scrollIntoView());
    }
    return true;
  };
}
