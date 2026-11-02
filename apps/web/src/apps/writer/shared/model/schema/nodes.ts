import type { DOMOutputSpec, Node as PMNode, NodeSpec } from 'prosemirror-model';
import { tableNodes, type CellAttributes } from 'prosemirror-tables';

import { OFFICE_THEME } from '@/components/office/theme';

import { boxDeclarations, DEFAULT_BOX, type BoxAttrs } from '../box';
import {
  cellBorderStyle,
  colorCss,
  inlineStyle,
  paraDeclarations,
  runDeclarations,
  tableBorderAttrs,
  tableBoxStyle,
} from '../css';
import { EQUATION_PLACEHOLDER, mathLatex, mathMarkup } from '../math';
import { emptyNumbering } from '../numbering';
import { defaultPageSetup } from '../page';
import { defaultStyles } from '../styles';
import type { NumRef, ParaProps, RunProps, TableBorders } from '../types';

/**
 * Block and inline nodes. Paragraphs carry their style, direct formatting
 * and list membership as Word's `w:pPr` does; lists are not nested nodes.
 * Everything that belongs to the document rather than its text lives in
 * the doc node's attributes, so edits to it share the undo history.
 */

function readJson(value: string | null): unknown {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

/** The document-level attributes and their defaults. */
export const DOC_ATTRS = {
  page: defaultPageSetup('en-GB'),
  styles: defaultStyles(),
  numbering: emptyNumbering(),
  theme: OFFICE_THEME,
  /** Headers and footers by kind, as ProseMirror JSON. */
  headers: {},
  footers: {},
  /** Comment threads by id; the `comment` mark anchors them in the text. */
  comments: {},
  properties: {},
  settings: {
    trackChanges: false,
    defaultTab: 36,
    lang: 'en-US',
    readOnly: false,
    hyphenation: false,
  },
  /** Page colour, or null for white. */
  background: null,
  watermark: null,
} as const;

export type DocAttrName = keyof typeof DOC_ATTRS;

const ALIGNS: Record<string, ParaProps['align']> = {
  left: 'left',
  start: 'left',
  center: 'center',
  right: 'right',
  end: 'right',
  justify: 'justify',
};

const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];

function paragraphAttrs(dom: HTMLElement, style?: string) {
  const props = (readJson(dom.getAttribute('data-props')) as ParaProps | null) ?? {};
  if (!dom.hasAttribute('data-props')) {
    const align = ALIGNS[dom.style.textAlign];
    if (align && align !== 'left') props.align = align;
  }
  return {
    style: dom.getAttribute('data-style') ?? style ?? 'Normal',
    props,
    num: readJson(dom.getAttribute('data-num')) as NumRef | null,
    mark: readJson(dom.getAttribute('data-mark')) as RunProps | null,
  };
}

function hasKeys(value: object | null | undefined): value is object {
  return !!value && Object.keys(value).length > 0;
}

const paragraph: NodeSpec = {
  group: 'block',
  content: 'inline*',
  attrs: {
    style: { default: 'Normal' },
    props: { default: {} },
    num: { default: null },
    mark: { default: null },
  },
  parseDOM: [
    { tag: 'p', getAttrs: (dom) => paragraphAttrs(dom) },
    ...HEADINGS.map((tag, i) => ({
      tag,
      getAttrs: (dom: HTMLElement) => paragraphAttrs(dom, `Heading${i + 1}`),
    })),
    { tag: 'blockquote > p', priority: 60, getAttrs: (dom) => paragraphAttrs(dom, 'Quote') },
  ],
  toDOM(node) {
    const { style, props, num, mark } = node.attrs as {
      style: string;
      props: ParaProps;
      num: NumRef | null;
      mark: RunProps | null;
    };
    const declarations = paraDeclarations(props);
    // An empty paragraph takes its height from its paragraph mark.
    if (mark && node.content.size === 0) Object.assign(declarations, runDeclarations(mark));
    const attrs: Record<string, string> = { class: 'w-p', 'data-style': style };
    if (hasKeys(props)) attrs['data-props'] = JSON.stringify(props);
    if (num) attrs['data-num'] = JSON.stringify(num);
    if (hasKeys(mark)) attrs['data-mark'] = JSON.stringify(mark);
    const css = inlineStyle(declarations);
    if (css) attrs.style = css;
    return ['p', attrs, 0];
  },
};

const page_break: NodeSpec = {
  group: 'block',
  atom: true,
  selectable: true,
  parseDOM: [
    { tag: 'div[data-page-break]' },
    {
      tag: 'br',
      priority: 60,
      getAttrs: (dom) =>
        /page-break-before:\s*always|break-before:\s*page/.test(dom.getAttribute('style') ?? '')
          ? null
          : false,
    },
  ],
  toDOM: () => [
    'div',
    { class: 'w-page-break', 'data-page-break': 'true', contenteditable: 'false' },
  ],
};

/**
 * A text box: paragraphs in a frame, anchored before the block that
 * follows it. Its own position, size and look are in its attributes.
 */
const text_box: NodeSpec = {
  group: 'block',
  content: '(paragraph | table)+',
  isolating: true,
  defining: true,
  attrs: Object.fromEntries(
    Object.entries(DEFAULT_BOX as unknown as Record<string, unknown>).map(([name, value]) => [
      name,
      { default: value },
    ]),
  ),
  parseDOM: [
    {
      tag: 'div.w-textbox',
      contentElement: '.w-textbox-body',
      getAttrs: (dom) => ({
        ...DEFAULT_BOX,
        ...(readJson(dom.getAttribute('data-box')) as Partial<BoxAttrs> | null),
      }),
    },
  ],
  toDOM(node) {
    const attrs = node.attrs as BoxAttrs;
    const { frame, body } = boxDeclarations(attrs, null);
    return [
      'div',
      {
        class: 'w-textbox',
        'data-wrap': attrs.wrap,
        'data-box': JSON.stringify(attrs),
        style: inlineStyle(frame),
      },
      ['div', { class: 'w-textbox-body', style: inlineStyle(body) }, 0],
    ];
  },
};

const toc: NodeSpec = {
  group: 'block',
  content: 'paragraph+',
  attrs: {
    levels: { default: 3 },
    links: { default: true },
    instr: { default: 'TOC \\o "1-3" \\h \\z \\u' },
  },
  defining: true,
  isolating: true,
  parseDOM: [
    {
      tag: 'div.w-toc',
      getAttrs: (dom) => ({
        levels: Number(dom.getAttribute('data-levels') ?? 3),
        links: dom.getAttribute('data-links') !== 'false',
        instr: dom.getAttribute('data-instr') ?? 'TOC \\o "1-3" \\h \\z \\u',
      }),
    },
  ],
  toDOM: (node) => [
    'div',
    {
      class: 'w-toc',
      'data-levels': String(node.attrs.levels),
      'data-links': String(node.attrs.links),
      'data-instr': String(node.attrs.instr),
    },
    0,
  ],
};

const tab: NodeSpec = {
  group: 'inline',
  inline: true,
  atom: true,
  // A click on a tab puts the caret beside it, as in Word, not selects it.
  selectable: false,
  parseDOM: [{ tag: 'span.w-tab' }],
  toDOM: () => ['span', { class: 'w-tab' }, '\t'],
  leafText: () => '\t',
};

const hard_break: NodeSpec = {
  group: 'inline',
  inline: true,
  selectable: false,
  /** `line`, or `column` for a column break. */
  attrs: { kind: { default: 'line' } },
  parseDOM: [{ tag: 'br', getAttrs: (dom) => ({ kind: dom.getAttribute('data-kind') ?? 'line' }) }],
  toDOM: (node) => [
    'br',
    node.attrs.kind === 'line' ? {} : { 'data-kind': String(node.attrs.kind) },
  ],
  leafText: () => '\n',
};

export type ImageWrap = 'inline' | 'square' | 'tight' | 'topBottom' | 'behind' | 'front';

const image: NodeSpec = {
  group: 'inline',
  inline: true,
  atom: true,
  draggable: true,
  attrs: {
    src: {},
    /** Size in points. */
    width: { default: null },
    height: { default: null },
    alt: { default: '' },
    title: { default: '' },
    name: { default: '' },
    wrap: { default: 'inline' },
    /** Offset from the paragraph for floating pictures, in points. */
    x: { default: 0 },
    y: { default: 0 },
    rotation: { default: 0 },
    /** Crop from each side as a fraction of the picture. */
    crop: { default: null },
    border: { default: null },
  },
  parseDOM: [
    {
      tag: 'img[src]',
      getAttrs: (dom) => {
        const width = Number(dom.getAttribute('width')) || null;
        const height = Number(dom.getAttribute('height')) || null;
        const data = readJson(dom.getAttribute('data-image')) as Record<string, unknown> | null;
        return {
          src: dom.getAttribute('src'),
          alt: dom.getAttribute('alt') ?? '',
          title: dom.getAttribute('title') ?? '',
          width: width && width * 0.75,
          height: height && height * 0.75,
          ...data,
        };
      },
    },
  ],
  toDOM(node) {
    const { src, width, height, alt, title, wrap, rotation, crop, border, x, y, name } =
      node.attrs as {
        src: string;
        width: number | null;
        height: number | null;
        alt: string;
        title: string;
        wrap: ImageWrap;
        rotation: number;
        crop: unknown;
        border: { width: number; color: string } | null;
        x: number;
        y: number;
        name: string;
      };
    const style: Record<string, string> = {};
    if (width) style.width = `${width}pt`;
    if (height) style.height = `${height}pt`;
    if (rotation) style.rotate = `${rotation}deg`;
    if (border) style.outline = `${border.width}pt solid ${colorCss(border.color) ?? '#000000'}`;
    const data = { wrap, rotation, crop, border, x, y, name };
    return [
      'img',
      {
        class: 'w-image',
        src,
        alt,
        title: title || null,
        'data-wrap': wrap,
        'data-image': JSON.stringify(data),
        style: inlineStyle(style),
        draggable: 'true',
      },
    ];
  },
};

/** Field types Writer computes; others keep the result they were saved with. */
export type FieldType =
  | 'PAGE'
  | 'NUMPAGES'
  | 'SECTIONPAGES'
  | 'DATE'
  | 'TIME'
  | 'CREATEDATE'
  | 'SAVEDATE'
  | 'AUTHOR'
  | 'TITLE'
  | 'SUBJECT'
  | 'KEYWORDS'
  | 'COMMENTS'
  | 'DOCPROPERTY'
  | 'LASTSAVEDBY'
  | 'FILENAME'
  | 'NUMWORDS'
  | 'NUMCHARS'
  | 'REF'
  | 'PAGEREF'
  | 'SEQ'
  | 'CITATION'
  | 'BIBLIOGRAPHY'
  | 'OTHER';

const field: NodeSpec = {
  group: 'inline',
  inline: true,
  atom: true,
  attrs: {
    type: { default: 'OTHER' },
    /** The field code, e.g. `PAGE \* roman`. */
    instr: { default: '' },
    /** The text shown, as last computed. */
    result: { default: '' },
  },
  parseDOM: [
    {
      tag: 'span[data-field]',
      getAttrs: (dom) => ({
        type: dom.getAttribute('data-field'),
        instr: dom.getAttribute('data-instr') ?? '',
        result: dom.textContent,
      }),
    },
  ],
  toDOM: (node) => [
    'span',
    {
      class: 'w-field',
      'data-field': String(node.attrs.type),
      'data-instr': String(node.attrs.instr),
    },
    String(node.attrs.result) || '​',
  ],
  leafText: (node) => String(node.attrs.result),
};

/** An equation in LaTeX, drawn as MathML; empty, it shows Word's placeholder. */
const equation: NodeSpec = {
  group: 'inline',
  inline: true,
  atom: true,
  attrs: { latex: { default: '' } },
  parseDOM: [
    {
      tag: 'span[data-equation]',
      getAttrs: (dom) => ({ latex: dom.getAttribute('data-equation') ?? '' }),
    },
    {
      tag: 'math',
      getAttrs: (dom) => {
        const latex = mathLatex(dom);
        return latex === null ? false : { latex };
      },
    },
  ],
  toDOM(node) {
    const latex = String(node.attrs.latex);
    const dom = document.createElement('span');
    dom.className = 'w-eq';
    dom.dataset.equation = latex;
    if (latex) dom.innerHTML = mathMarkup(latex);
    else dom.textContent = EQUATION_PLACEHOLDER;
    return dom;
  },
  leafText: (node) => String(node.attrs.latex),
};

/** A footnote or endnote reference; the note's text travels with it. */
const footnote: NodeSpec = {
  group: 'inline',
  inline: true,
  atom: true,
  attrs: {
    kind: { default: 'foot' },
    /** The note's paragraphs as ProseMirror JSON. */
    content: { default: [] },
    /** A custom mark instead of the automatic number. */
    custom: { default: null },
  },
  parseDOM: [
    {
      tag: 'sup[data-footnote]',
      getAttrs: (dom) => ({
        kind: dom.getAttribute('data-footnote') === 'end' ? 'end' : 'foot',
        content: (readJson(dom.getAttribute('data-content')) as unknown[] | null) ?? [],
        custom: dom.getAttribute('data-custom'),
      }),
    },
  ],
  toDOM(node) {
    const custom = node.attrs.custom as string | null;
    const spec: DOMOutputSpec = [
      'sup',
      {
        class: 'w-note',
        'data-footnote': String(node.attrs.kind),
        'data-content': JSON.stringify(node.attrs.content),
        ...(custom ? { 'data-custom': custom } : {}),
      },
      custom ?? '',
    ];
    return spec;
  },
};

const bookmark: NodeSpec = {
  group: 'inline',
  inline: true,
  atom: true,
  selectable: false,
  attrs: { name: {} },
  parseDOM: [
    {
      tag: 'span[data-bookmark]',
      getAttrs: (dom) => ({ name: dom.getAttribute('data-bookmark') }),
    },
    { tag: 'a[name]:not([href])', getAttrs: (dom) => ({ name: dom.getAttribute('name') }) },
  ],
  toDOM: (node) => [
    'span',
    {
      class: 'w-bookmark',
      'data-bookmark': String(node.attrs.name),
      id: `bm-${String(node.attrs.name)}`,
    },
  ],
  leafText: () => '',
};

function cellAttr(name: string, dataName: string, json = false): CellAttributes {
  return {
    default: null,
    getFromDOM: (dom: HTMLElement) => {
      const value = dom.getAttribute(dataName);
      return json ? readJson(value) : value;
    },
    setDOMAttr: (value: unknown, attrs: Record<string, unknown>) => {
      if (value === null || value === undefined) return;
      const text = typeof value === 'string' ? value : JSON.stringify(value);
      attrs[dataName] = text;
      const style = typeof attrs.style === 'string' ? attrs.style : '';
      if (name === 'background')
        attrs.style = `${style}background-color: ${colorCss(text) ?? 'transparent'};`;
      if (name === 'valign')
        attrs.style = `${style}vertical-align: ${text === 'center' ? 'middle' : text};`;
      if (name === 'borders') attrs.style = `${style}${cellBorderStyle(value)}`;
    },
  };
}

type CellMargins = Partial<Record<'top' | 'bottom' | 'left' | 'right', number>>;

const tables = tableNodes({
  tableGroup: 'block',
  cellContent: '(paragraph | table)+',
  cellAttributes: {
    background: cellAttr('background', 'data-background'),
    valign: cellAttr('valign', 'data-valign'),
    borders: cellAttr('borders', 'data-borders', true),
    /** Text direction: `lrTb` (normal), `tbRl` or `btLr`. */
    direction: cellAttr('direction', 'data-direction'),
  },
});

const table: NodeSpec = {
  ...tables.table,
  attrs: {
    style: { default: 'TableGrid' },
    /** Width in points, or null to fit the contents (auto). */
    width: { default: null },
    align: { default: 'left' },
    indent: { default: 0 },
    /** Which parts of the table style apply (Table Design options). */
    look: {
      default: {
        firstRow: true,
        lastRow: false,
        firstColumn: true,
        lastColumn: false,
        bandedRows: true,
        bandedColumns: false,
      },
    },
    borders: { default: null },
    cellMargins: { default: null },
    /** Word's table layout: `fixed` column widths, or `autofit` to the contents. */
    layout: { default: 'fixed' },
  },
  parseDOM: [
    {
      tag: 'table',
      getAttrs: (dom) => ({
        style: dom.getAttribute('data-style') ?? 'TableGrid',
        width: Number(dom.getAttribute('data-width')) || null,
        align: dom.getAttribute('data-align') ?? 'left',
        indent: Number(dom.getAttribute('data-indent')) || 0,
        look: readJson(dom.getAttribute('data-look')) ?? undefined,
        borders: readJson(dom.getAttribute('data-borders')),
        cellMargins: readJson(dom.getAttribute('data-cell-margins')),
        layout: dom.getAttribute('data-layout') ?? 'fixed',
      }),
    },
  ],
  toDOM(node) {
    const attrs = node.attrs as {
      style: string;
      width: number | null;
      align: string;
      indent: number;
      look: object;
      borders: object | null;
      cellMargins: object | null;
      layout: string;
    };
    const dom: Record<string, string> = {
      class: 'w-table',
      'data-style': attrs.style,
      'data-align': attrs.align,
      'data-look': JSON.stringify(attrs.look),
    };
    if (attrs.width) dom['data-width'] = String(attrs.width);
    if (attrs.indent) dom['data-indent'] = String(attrs.indent);
    if (attrs.borders) {
      dom['data-borders'] = JSON.stringify(attrs.borders);
      Object.assign(dom, tableBorderAttrs(attrs.borders as TableBorders));
    }
    if (attrs.cellMargins) dom['data-cell-margins'] = JSON.stringify(attrs.cellMargins);
    const box = tableBoxStyle(attrs.cellMargins, attrs.indent);
    if (box) dom.style = dom.style ? `${dom.style};${box}` : box;
    if (attrs.layout !== 'fixed') dom['data-layout'] = attrs.layout;
    return ['table', dom, ['tbody', 0]];
  },
};

const table_row: NodeSpec = {
  ...tables.table_row,
  attrs: {
    /** Repeat as a header row at the top of each page. */
    header: { default: false },
    /** Height in points, with Word's rule: at least, or exactly. */
    height: { default: null },
    heightRule: { default: 'atLeast' },
    /** Keep the row on one page. */
    cantSplit: { default: false },
  },
  parseDOM: [
    {
      tag: 'tr',
      getAttrs: (dom) => ({
        header: dom.hasAttribute('data-header'),
        height: Number(dom.getAttribute('data-height')) || null,
        heightRule: dom.getAttribute('data-height-rule') ?? 'atLeast',
        cantSplit: dom.hasAttribute('data-cant-split'),
      }),
    },
  ],
  toDOM(node) {
    const { header, height, heightRule, cantSplit } = node.attrs as {
      header: boolean;
      height: number | null;
      heightRule: string;
      cantSplit: boolean;
    };
    const dom: Record<string, string> = {};
    if (header) dom['data-header'] = 'true';
    if (cantSplit) dom['data-cant-split'] = 'true';
    if (height) {
      dom['data-height'] = String(height);
      dom['data-height-rule'] = heightRule;
      dom.style = `height: ${height}pt`;
    }
    return ['tr', dom, 0];
  },
};

export const nodes = {
  doc: {
    content: 'block+',
    attrs: Object.fromEntries(
      Object.entries(DOC_ATTRS).map(([name, value]) => [name, { default: value }]),
    ),
  },
  paragraph,
  table,
  table_row,
  table_cell: tables.table_cell,
  table_header: tables.table_header,
  page_break,
  toc,
  text_box,
  text: { group: 'inline' },
  tab,
  hard_break,
  image,
  field,
  equation,
  footnote,
  bookmark,
} satisfies Record<string, NodeSpec>;

/** Text of a node including tabs and line breaks, as Word's plain text export gives it. */
export function plainText(node: PMNode): string {
  return node.textBetween(
    0,
    node.content.size,
    '\n',
    (leaf) => leaf.type.spec.leafText?.(leaf) ?? '',
  );
}
