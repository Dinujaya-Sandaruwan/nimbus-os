import type { Mark, Node as PMNode } from 'prosemirror-model';

import { docAttrs } from '../../shared/model/document';
import { addList, bulletLevels, numberLevels } from '../../shared/model/numbering';
import { textWidth } from '../../shared/model/page';
import { schema } from '../../shared/model/schema';
import type { NumRef, ParaProps } from '../../shared/model/types';

import { decodeText, documentOf } from './readText';

const PX_PER_PT = 96 / 72;
const BLOCKS = new Set(
  'ADDRESS ARTICLE ASIDE BLOCKQUOTE BODY CENTER DD DETAILS DIV DL DT FIELDSET FIGCAPTION FIGURE FOOTER FORM H1 H2 H3 H4 H5 H6 HEADER HR LI MAIN NAV OL P PRE SECTION SUMMARY TABLE UL'.split(
    ' ',
  ),
);
const SKIPPED = new Set(['HEAD', 'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'IFRAME', 'OBJECT']);

interface Context {
  style?: string;
  props?: ParaProps;
  num?: NumRef;
  marks: readonly Mark[];
}

const { marks: M, nodes: N } = schema;

function colorOf(value: string): string | null {
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) return value.toLowerCase();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(value);
  if (short)
    return `#${short
      .slice(1)
      .map((d) => d + d)
      .join('')}`.toLowerCase();
  const rgb = /^rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)/.exec(value);
  if (!rgb) return null;
  const pair = (d: string | undefined) => Number(d).toString(16).padStart(2, '0');
  return `#${pair(rgb[1])}${pair(rgb[2])}${pair(rgb[3])}`;
}

/** What an inline element adds to the formatting of the text in it. */
function marksOf(element: HTMLElement, marks: readonly Mark[]): readonly Mark[] {
  const added: Mark[] = [];
  switch (element.tagName) {
    case 'B':
    case 'STRONG':
      added.push(M.bold.create());
      break;
    case 'I':
    case 'EM':
    case 'CITE':
      added.push(M.italic.create());
      break;
    case 'U':
    case 'INS':
      added.push(M.underline.create());
      break;
    case 'S':
    case 'STRIKE':
    case 'DEL':
      added.push(M.strike.create());
      break;
    case 'SUP':
      added.push(M.vert_align.create({ value: 'superscript' }));
      break;
    case 'SUB':
      added.push(M.vert_align.create({ value: 'subscript' }));
      break;
    case 'CODE':
    case 'KBD':
    case 'SAMP':
      added.push(M.font.create({ family: 'Courier New' }));
      break;
    case 'A': {
      const href = element.getAttribute('href') ?? '';
      if (/^(https?:|mailto:)/i.test(href)) added.push(M.link.create({ href }));
      break;
    }
  }
  const { fontWeight, fontStyle, textDecorationLine, color } = element.style;
  if (fontWeight === 'bold' || Number(fontWeight) >= 600) added.push(M.bold.create());
  if (fontStyle === 'italic') added.push(M.italic.create());
  if (textDecorationLine.includes('underline')) added.push(M.underline.create());
  if (textDecorationLine.includes('line-through')) added.push(M.strike.create());
  const value = color && colorOf(color);
  if (value) added.push(M.color.create({ value }));
  return added.reduce((all, mark) => mark.addToSet(all), marks);
}

/** A picture embedded in the file; one elsewhere on the web can't be, so it's left out. */
function picture(element: HTMLElement, marks: readonly Mark[]): PMNode | null {
  const src = element.getAttribute('src') ?? '';
  if (!/^data:image\//i.test(src)) return null;
  const width = Number(element.getAttribute('width')) || Number(element.dataset.naturalWidth) || 0;
  const height =
    Number(element.getAttribute('height')) || Number(element.dataset.naturalHeight) || 0;
  return N.image.create(
    {
      src,
      alt: element.getAttribute('alt') ?? '',
      width: width ? width / PX_PER_PT : null,
      height: height ? height / PX_PER_PT : null,
    },
    null,
    marks,
  );
}

function inline(node: Node, marks: readonly Mark[], pre: boolean, out: PMNode[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = pre ? node.textContent : node.textContent?.replace(/\s+/g, ' ');
    if (text) out.push(schema.text(text, marks));
    return;
  }
  if (!(node instanceof HTMLElement) || SKIPPED.has(node.tagName)) return;
  if (node.tagName === 'BR') {
    out.push(N.hard_break.create(null, null, marks));
  } else if (node.tagName === 'IMG') {
    const image = picture(node, marks);
    if (image) out.push(image);
  } else {
    const inner = marksOf(node, marks);
    node.childNodes.forEach((child) => inline(child, inner, pre, out));
  }
}

/** Takes off the spaces that HTML ignores at a paragraph's ends. */
function trimmed(content: PMNode[]): PMNode[] {
  const out = [...content];
  const first = out[0];
  if (first?.isText) {
    const text = first.text?.replace(/^\s+/, '');
    if (text) out[0] = schema.text(text, first.marks);
    else out.shift();
  }
  const last = out[out.length - 1];
  if (last?.isText) {
    const text = last.text?.replace(/\s+$/, '');
    if (text) out[out.length - 1] = schema.text(text, last.marks);
    else out.pop();
  }
  return out;
}

class Reader {
  numbering = docAttrs(documentOf([])).numbering;
  private readonly column = textWidth(docAttrs(documentOf([])).page) * PX_PER_PT;

  private paragraph(content: PMNode[], context: Context): PMNode {
    return N.paragraph.create(
      {
        style: context.style ?? (context.num ? 'ListParagraph' : 'Normal'),
        props: context.props ?? {},
        num: context.num ?? null,
      },
      content,
    );
  }

  private propsOf(element: HTMLElement, context: Context): ParaProps {
    const align = element.style.textAlign || element.getAttribute('align');
    const props = { ...context.props };
    if (element.tagName === 'CENTER' || align === 'center') props.align = 'center';
    else if (align === 'right') props.align = 'right';
    else if (align === 'justify') props.align = 'justify';
    else if (align === 'left') props.align = 'left';
    return props;
  }

  private list(element: HTMLElement, context: Context): PMNode[] {
    const level = context.num ? Math.min(context.num.level + 1, 8) : 0;
    const added = addList(
      this.numbering,
      element.tagName === 'OL' ? numberLevels() : bulletLevels(),
    );
    this.numbering = added.numbering;
    const out: PMNode[] = [];
    for (const item of Array.from(element.children)) {
      if (!(item instanceof HTMLElement)) continue;
      const num = { numId: added.numId, level };
      out.push(...this.children(item, { ...context, num, style: undefined }));
    }
    return out;
  }

  private table(element: HTMLElement, context: Context): PMNode[] {
    const rows = Array.from(element.querySelectorAll('tr')).filter(
      (row) => row.closest('table') === element,
    );
    const columns = Math.max(
      0,
      ...rows.map((row) =>
        Array.from(row.cells).reduce((sum, cell) => sum + (cell.colSpan || 1), 0),
      ),
    );
    if (!columns) return [];
    const width = Math.floor(this.column / columns);
    return [
      N.table.create(
        { style: 'TableGrid' },
        rows.map((row) => {
          const cells = Array.from(row.cells);
          const missing = columns - cells.reduce((sum, cell) => sum + (cell.colSpan || 1), 0);
          return N.table_row.create({ header: cells.every((cell) => cell.tagName === 'TH') }, [
            ...cells.map((cell) => {
              const colspan = cell.colSpan || 1;
              const marks =
                cell.tagName === 'TH' ? M.bold.create().addToSet(context.marks) : context.marks;
              const content = this.children(cell, {
                marks,
                props: { spaceAfter: 0, ...this.propsOf(cell, { marks }) },
              });
              return N.table_cell.create(
                { colspan, rowspan: 1, colwidth: Array<number>(colspan).fill(width) },
                content.length ? content : [N.paragraph.create()],
              );
            }),
            ...Array.from({ length: Math.max(0, missing) }, () =>
              N.table_cell.create({ colwidth: [width] }, N.paragraph.create()),
            ),
          ]);
        }),
      ),
      // A table can't end the body or stand against the next one.
      N.paragraph.create({ props: { spaceAfter: 0 } }),
    ];
  }

  private block(element: HTMLElement, context: Context): PMNode[] {
    const here: Context = { ...context, props: this.propsOf(element, context) };
    const heading = /^H([1-6])$/.exec(element.tagName);
    if (heading) return this.children(element, { ...here, style: `Heading${heading[1]}` });
    switch (element.tagName) {
      case 'UL':
      case 'OL':
        return this.list(element, context);
      case 'TABLE':
        return this.table(element, context);
      case 'HR':
        return [
          this.paragraph([], {
            ...here,
            props: {
              borders: { bottom: { style: 'single', width: 0.75, color: 'auto', space: 1 } },
            },
          }),
        ];
      case 'BLOCKQUOTE':
        return this.children(element, { ...here, style: 'Quote' });
      case 'FIGCAPTION':
        return this.children(element, { ...here, style: 'Caption' });
      case 'PRE': {
        const code = M.font.create({ family: 'Courier New' }).addToSet(context.marks);
        const lines: PMNode[] = [];
        let line: PMNode[] = [];
        const runs: PMNode[] = [];
        element.childNodes.forEach((child) => inline(child, code, true, runs));
        const end = () => {
          lines.push(this.paragraph(line, { ...here, style: 'NoSpacing' }));
          line = [];
        };
        for (const run of runs) {
          if (!run.isText) {
            line.push(run);
            continue;
          }
          (run.text ?? '')
            .replace(/\n$/, '')
            .split('\n')
            .forEach((text, index) => {
              if (index) end();
              if (text) line.push(schema.text(text, run.marks));
            });
        }
        end();
        return lines;
      }
      default:
        return this.children(element, here);
    }
  }

  /** A container's blocks in order, with any loose text between them as paragraphs. */
  children(parent: Element, context: Context): PMNode[] {
    const out: PMNode[] = [];
    let loose: PMNode[] = [];
    const flush = () => {
      const hadLoose = loose.some((node) => !node.isText);
      const content = trimmed(loose);
      // A <br> ending a block adds no line in HTML.
      if (content[content.length - 1]?.type === N.hard_break) content.pop();
      loose = [];
      if (content.length || hadLoose) out.push(this.paragraph(content, context));
    };
    parent.childNodes.forEach((child) => {
      if (child instanceof HTMLElement && SKIPPED.has(child.tagName)) return;
      if (child instanceof HTMLElement && BLOCKS.has(child.tagName)) {
        flush();
        out.push(...this.block(child, context));
      } else {
        inline(child, context.marks, false, loose);
      }
    });
    flush();
    // <p></p> is an empty line in the source, and headings without text aren't kept.
    if (!out.length && parent.tagName === 'P') out.push(this.paragraph([], context));
    return out;
  }
}

/** Reads each embedded picture's size, for those whose tag doesn't say. */
async function measurePictures(page: Document): Promise<void> {
  const pictures = Array.from(page.querySelectorAll('img')).filter(
    (image) => /^data:image\//i.test(image.src) && !image.getAttribute('width'),
  );
  await Promise.all(
    pictures.map(
      (image) =>
        new Promise<void>((resolve) => {
          const probe = new Image();
          probe.onload = () => {
            image.dataset.naturalWidth = String(probe.naturalWidth);
            image.dataset.naturalHeight = String(probe.naturalHeight);
            resolve();
          };
          probe.onerror = () => resolve();
          probe.src = image.src;
        }),
    ),
  );
}

/** A web page's text, headings, lists, tables and embedded pictures, without its look. */
export async function htmlToDocument(html: string): Promise<PMNode> {
  const page = new DOMParser().parseFromString(html, 'text/html');
  await measurePictures(page);
  const reader = new Reader();
  const content = reader.children(page.body, { marks: [] });
  const title = page.title.trim();
  const base = docAttrs(documentOf([]));
  return documentOf(content, {
    numbering: reader.numbering,
    properties: title ? { ...base.properties, title } : base.properties,
  });
}

export const readHtml = (bytes: Uint8Array): Promise<PMNode> => htmlToDocument(decodeText(bytes));
