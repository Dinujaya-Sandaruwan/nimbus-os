import type { ParaProps, RunProps, StyleDef, Styles } from './types';

/**
 * The built-in styles of Word's blank document (Normal.dotm, 2013 to
 * 2022), with the same ids Word writes to `styles.xml` so documents
 * round-trip and look the same.
 */

const HEADING_COLOR = 'accent1-25';
const HEADING_DARK = 'accent1-50';

function heading(level: number, para: ParaProps, run: RunProps): StyleDef {
  return {
    id: `Heading${level}`,
    name: `heading ${level}`,
    type: 'paragraph',
    basedOn: 'Normal',
    next: 'Normal',
    link: `Heading${level}Char`,
    para: {
      keepNext: true,
      keepLines: true,
      spaceBefore: 2,
      spaceAfter: 0,
      outlineLevel: level - 1,
      ...para,
    },
    run: { font: '+heading', ...run },
    quick: true,
    priority: 9,
    unhideWhenUsed: level > 2,
  };
}

function toc(level: number): StyleDef {
  return {
    id: `TOC${level}`,
    name: `toc ${level}`,
    type: 'paragraph',
    basedOn: 'Normal',
    next: 'Normal',
    para: { spaceAfter: 5, ...(level > 1 ? { indentLeft: (level - 1) * 11 } : {}) },
    priority: 39,
    unhideWhenUsed: true,
  };
}

function character(
  id: string,
  name: string,
  run: RunProps,
  extra: Partial<StyleDef> = {},
): StyleDef {
  return { id, name, type: 'character', basedOn: 'DefaultParagraphFont', run, ...extra };
}

const BUILT_IN: StyleDef[] = [
  { id: 'Normal', name: 'Normal', type: 'paragraph', quick: true, priority: 0 },
  {
    id: 'NoSpacing',
    name: 'No Spacing',
    type: 'paragraph',
    para: { spaceAfter: 0, line: 1, lineRule: 'auto' },
    quick: true,
    priority: 1,
  },
  heading(1, { spaceBefore: 12 }, { size: 16, color: HEADING_COLOR }),
  heading(2, {}, { size: 13, color: HEADING_COLOR }),
  heading(3, {}, { size: 12, color: HEADING_DARK }),
  heading(4, {}, { italic: true, color: HEADING_COLOR }),
  heading(5, {}, { color: HEADING_COLOR }),
  heading(6, {}, { color: HEADING_DARK }),
  heading(7, {}, { italic: true, color: HEADING_DARK }),
  heading(8, {}, { size: 10.5, color: 'text1+15' }),
  heading(9, {}, { size: 10.5, italic: true, color: 'text1+15' }),
  {
    id: 'Title',
    name: 'Title',
    type: 'paragraph',
    basedOn: 'Normal',
    next: 'Normal',
    link: 'TitleChar',
    para: { spaceAfter: 0, line: 1, lineRule: 'auto', contextualSpacing: true },
    run: { font: '+heading', size: 28, spacing: -0.5 },
    quick: true,
    priority: 10,
  },
  {
    id: 'Subtitle',
    name: 'Subtitle',
    type: 'paragraph',
    basedOn: 'Normal',
    next: 'Normal',
    link: 'SubtitleChar',
    run: { color: 'text1+35', spacing: 0.75 },
    quick: true,
    priority: 11,
  },
  {
    id: 'Quote',
    name: 'Quote',
    type: 'paragraph',
    basedOn: 'Normal',
    next: 'Normal',
    link: 'QuoteChar',
    para: { spaceBefore: 10, indentLeft: 43.2, indentRight: 43.2, align: 'center' },
    run: { italic: true, color: 'text1+25' },
    quick: true,
    priority: 29,
  },
  {
    id: 'IntenseQuote',
    name: 'Intense Quote',
    type: 'paragraph',
    basedOn: 'Normal',
    next: 'Normal',
    link: 'IntenseQuoteChar',
    para: {
      spaceBefore: 18,
      spaceAfter: 18,
      indentLeft: 43.2,
      indentRight: 43.2,
      align: 'center',
      borders: {
        top: { style: 'single', width: 0.5, color: 'accent1', space: 10 },
        bottom: { style: 'single', width: 0.5, color: 'accent1', space: 10 },
      },
    },
    run: { italic: true, color: 'accent1' },
    quick: true,
    priority: 30,
  },
  {
    id: 'ListParagraph',
    name: 'List Paragraph',
    type: 'paragraph',
    basedOn: 'Normal',
    para: { indentLeft: 36, contextualSpacing: true },
    quick: true,
    priority: 34,
  },
  {
    id: 'Caption',
    name: 'caption',
    type: 'paragraph',
    basedOn: 'Normal',
    next: 'Normal',
    para: { spaceAfter: 10, line: 1, lineRule: 'auto' },
    run: { italic: true, size: 9, color: 'text2' },
    priority: 35,
    unhideWhenUsed: true,
  },
  {
    id: 'TOCHeading',
    name: 'TOC Heading',
    type: 'paragraph',
    basedOn: 'Heading1',
    next: 'Normal',
    para: { outlineLevel: 9 },
    priority: 39,
    unhideWhenUsed: true,
  },
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(toc),
  {
    id: 'Header',
    name: 'header',
    type: 'paragraph',
    basedOn: 'Normal',
    link: 'HeaderChar',
    para: {
      spaceAfter: 0,
      line: 1,
      lineRule: 'auto',
      tabs: [
        { pos: 234, align: 'center', leader: 'none' },
        { pos: 468, align: 'right', leader: 'none' },
      ],
    },
    priority: 99,
    unhideWhenUsed: true,
  },
  {
    id: 'Footer',
    name: 'footer',
    type: 'paragraph',
    basedOn: 'Normal',
    link: 'FooterChar',
    para: {
      spaceAfter: 0,
      line: 1,
      lineRule: 'auto',
      tabs: [
        { pos: 234, align: 'center', leader: 'none' },
        { pos: 468, align: 'right', leader: 'none' },
      ],
    },
    priority: 99,
    unhideWhenUsed: true,
  },
  {
    id: 'FootnoteText',
    name: 'footnote text',
    type: 'paragraph',
    basedOn: 'Normal',
    link: 'FootnoteTextChar',
    para: { spaceAfter: 0, line: 1, lineRule: 'auto' },
    run: { size: 10 },
    priority: 99,
    semiHidden: true,
    unhideWhenUsed: true,
  },
  {
    id: 'EndnoteText',
    name: 'endnote text',
    type: 'paragraph',
    basedOn: 'Normal',
    link: 'EndnoteTextChar',
    para: { spaceAfter: 0, line: 1, lineRule: 'auto' },
    run: { size: 10 },
    priority: 99,
    semiHidden: true,
    unhideWhenUsed: true,
  },
  {
    id: 'CommentText',
    name: 'annotation text',
    type: 'paragraph',
    basedOn: 'Normal',
    para: { line: 1, lineRule: 'auto' },
    run: { size: 10 },
    priority: 99,
    semiHidden: true,
    unhideWhenUsed: true,
  },
  {
    id: 'Bibliography',
    name: 'Bibliography',
    type: 'paragraph',
    basedOn: 'Normal',
    next: 'Normal',
    priority: 37,
    unhideWhenUsed: true,
  },
  {
    id: 'TableofFigures',
    name: 'table of figures',
    type: 'paragraph',
    basedOn: 'Normal',
    next: 'Normal',
    para: { spaceAfter: 0 },
    priority: 99,
    unhideWhenUsed: true,
  },
  {
    id: 'Index1',
    name: 'index 1',
    type: 'paragraph',
    basedOn: 'Normal',
    next: 'Normal',
    para: { spaceAfter: 0, indentLeft: 11, indentFirst: -11 },
    priority: 99,
    unhideWhenUsed: true,
  },
  {
    id: 'Index2',
    name: 'index 2',
    type: 'paragraph',
    basedOn: 'Normal',
    next: 'Normal',
    para: { spaceAfter: 0, indentLeft: 22, indentFirst: -11 },
    priority: 99,
    unhideWhenUsed: true,
  },
  {
    id: 'DefaultParagraphFont',
    name: 'Default Paragraph Font',
    type: 'character',
    priority: 1,
    semiHidden: true,
  },
  character(
    'SubtleEmphasis',
    'Subtle Emphasis',
    { italic: true, color: 'text1+25' },
    { quick: true, priority: 19 },
  ),
  character('Emphasis', 'Emphasis', { italic: true }, { quick: true, priority: 20 }),
  character(
    'IntenseEmphasis',
    'Intense Emphasis',
    { italic: true, color: 'accent1' },
    { quick: true, priority: 21 },
  ),
  character('Strong', 'Strong', { bold: true }, { quick: true, priority: 22 }),
  character(
    'SubtleReference',
    'Subtle Reference',
    { smallCaps: true, color: 'text1+35' },
    { quick: true, priority: 31 },
  ),
  character(
    'IntenseReference',
    'Intense Reference',
    { bold: true, smallCaps: true, color: 'accent1', spacing: 0.25 },
    { quick: true, priority: 32 },
  ),
  character(
    'BookTitle',
    'Book Title',
    { bold: true, italic: true, spacing: 0.25 },
    { quick: true, priority: 33 },
  ),
  character(
    'Hyperlink',
    'Hyperlink',
    { color: 'hyperlink', underline: 'single' },
    { priority: 99, unhideWhenUsed: true },
  ),
  character(
    'FollowedHyperlink',
    'FollowedHyperlink',
    { color: 'followedHyperlink', underline: 'single' },
    { priority: 99, semiHidden: true, unhideWhenUsed: true },
  ),
  character(
    'FootnoteReference',
    'footnote reference',
    { vertAlign: 'superscript' },
    { priority: 99, semiHidden: true },
  ),
  character(
    'EndnoteReference',
    'endnote reference',
    { vertAlign: 'superscript' },
    { priority: 99, semiHidden: true },
  ),
  character(
    'CommentReference',
    'annotation reference',
    { size: 8 },
    { priority: 99, semiHidden: true },
  ),
  character(
    'PlaceholderText',
    'Placeholder Text',
    { color: '#808080' },
    { priority: 99, semiHidden: true },
  ),
  {
    id: 'TableNormal',
    name: 'Normal Table',
    type: 'table',
    priority: 99,
    semiHidden: true,
    table: {},
  },
  {
    id: 'TableGrid',
    name: 'Table Grid',
    type: 'table',
    basedOn: 'TableNormal',
    priority: 39,
    para: { spaceAfter: 0, line: 1, lineRule: 'auto' },
    table: {
      wholeTable: {
        borders: {
          top: { style: 'single', width: 0.5, color: 'auto', space: 0 },
          bottom: { style: 'single', width: 0.5, color: 'auto', space: 0 },
          left: { style: 'single', width: 0.5, color: 'auto', space: 0 },
          right: { style: 'single', width: 0.5, color: 'auto', space: 0 },
          insideH: { style: 'single', width: 0.5, color: 'auto', space: 0 },
          insideV: { style: 'single', width: 0.5, color: 'auto', space: 0 },
        },
      },
    },
  },
];

/** Adds the character style Word pairs with each linked paragraph style. */
function withLinkedCharacters(styles: StyleDef[]): StyleDef[] {
  const linked = styles
    .filter((style) => style.type === 'paragraph' && style.link)
    .map((style): StyleDef => ({
      id: style.link ?? '',
      name: `${style.name.replace(/^\w/, (c) => c.toUpperCase())} Char`,
      type: 'character',
      basedOn: 'DefaultParagraphFont',
      link: style.id,
      ...(style.run ? { run: style.run } : {}),
      priority: style.priority ?? 99,
      ...(style.unhideWhenUsed ? { unhideWhenUsed: true } : {}),
    }));
  return [...styles, ...linked];
}

/** Formatting under every style: Calibri 11 pt, 8 pt after, 1.08 lines. */
export const DOC_DEFAULTS: Styles['defaults'] = {
  para: { spaceAfter: 8, line: 1.08, lineRule: 'auto', widowControl: true },
  run: { font: '+body', size: 11 },
};

export function defaultStyles(): Styles {
  const byId: Record<string, StyleDef> = {};
  for (const style of withLinkedCharacters(BUILT_IN)) byId[style.id] = style;
  return { defaults: DOC_DEFAULTS, byId };
}
