import type { Mark, Node as PMNode } from 'prosemirror-model';

import { schema } from '../../shared/model/schema';
import type { ParaProps } from '../../shared/model/types';

import { documentOf } from './readText';

/** Destinations whose text isn't the document's: tables of fonts and colours, metadata, pictures. */
const SKIPPED = new Set(
  'fonttbl colortbl stylesheet info pict header headerl headerr headerf footer footerl footerr footerf footnote annotation listtable listoverridetable generator themedata colorschememapping latentstyles datastore xmlnstbl rsidtbl'.split(
    ' ',
  ),
);

interface Format {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  /** How many characters to skip after a \u, whose fallback follows it. */
  skip: number;
  hidden: boolean;
}

const PLAIN: Format = {
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  skip: 1,
  hidden: false,
};

function marksOf(format: Format): Mark[] {
  const marks: Mark[] = [];
  if (format.bold) marks.push(schema.marks.bold.create());
  if (format.italic) marks.push(schema.marks.italic.create());
  if (format.underline) marks.push(schema.marks.underline.create());
  if (format.strike) marks.push(schema.marks.strike.create());
  return marks;
}

/** A Rich Text file's paragraphs and their emphasis and alignment. Its pictures and tables' borders are left. */
export function rtfToDocument(rtf: string): PMNode {
  if (!rtf.trimStart().startsWith('{\\rtf')) throw new Error('This isn’t a valid RTF file.');
  const paragraphs: PMNode[] = [];
  let content: PMNode[] = [];
  let props: ParaProps = {};
  let format: Format = { ...PLAIN };
  const stack: Format[] = [];
  let text = '';
  let skipFallback = 0;
  // The group depth a destination being skipped began at, while one is.
  let skipping: number | null = null;

  const flushText = () => {
    if (text) content.push(schema.text(text, marksOf(format)));
    text = '';
  };
  const endParagraph = () => {
    flushText();
    paragraphs.push(schema.nodes.paragraph.create({ props }, content));
    content = [];
  };
  const add = (chars: string) => {
    if (skipping === null && !format.hidden) text += chars;
  };

  let i = rtf.indexOf('{');
  while (i < rtf.length) {
    const c = rtf.charAt(i);
    if (c === '{') {
      flushText();
      stack.push({ ...format });
      i += 1;
      // \* marks a destination to skip when it isn't known, and we know none of those.
      if (rtf.startsWith('\\*', i) && skipping === null) skipping = stack.length;
    } else if (c === '}') {
      flushText();
      if (skipping !== null && stack.length <= skipping) skipping = null;
      format = stack.pop() ?? format;
      i += 1;
    } else if (c === '\\') {
      const next = rtf.charAt(i + 1);
      if (next === "'") {
        const code = parseInt(rtf.slice(i + 2, i + 4), 16);
        i += 4;
        if (skipFallback > 0) skipFallback -= 1;
        else if (Number.isFinite(code)) {
          add(new TextDecoder('windows-1252').decode(new Uint8Array([code])));
        }
        continue;
      }
      const word = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(rtf.slice(i, i + 40));
      if (!word) {
        // An escaped symbol.
        if (next === '~') add(' ');
        else if (next === '_') add('‑');
        else if (next === '\n' || next === '\r') {
          if (skipping === null) endParagraph();
        } else if ('\\{}'.includes(next)) add(next);
        i += 2;
        continue;
      }
      i += word[0].length;
      const name = word[1] ?? '';
      const value = word[2] === undefined ? null : Number(word[2]);
      const on = value !== 0;
      if (SKIPPED.has(name) && skipping === null) {
        skipping = stack.length;
        continue;
      }
      if (skipping !== null) continue;
      switch (name) {
        case 'par':
        case 'sect':
          endParagraph();
          break;
        case 'line':
          flushText();
          content.push(schema.nodes.hard_break.create(null, null, marksOf(format)));
          break;
        case 'tab':
          flushText();
          content.push(schema.nodes.tab.create(null, null, marksOf(format)));
          break;
        case 'cell':
          flushText();
          content.push(schema.nodes.tab.create());
          break;
        case 'row':
          endParagraph();
          break;
        case 'pard':
          props = {};
          break;
        case 'plain':
          flushText();
          format = { ...PLAIN, skip: format.skip };
          break;
        case 'b':
        case 'i':
        case 'strike':
        case 'v': {
          flushText();
          if (name === 'b') format.bold = on;
          if (name === 'i') format.italic = on;
          if (name === 'strike') format.strike = on;
          if (name === 'v') format.hidden = on;
          break;
        }
        case 'ul':
          flushText();
          format.underline = on;
          break;
        case 'ulnone':
          flushText();
          format.underline = false;
          break;
        case 'qc':
          props = { ...props, align: 'center' };
          break;
        case 'qr':
          props = { ...props, align: 'right' };
          break;
        case 'qj':
          props = { ...props, align: 'justify' };
          break;
        case 'ql':
          props = { ...props, align: 'left' };
          break;
        case 'uc':
          format.skip = value ?? 1;
          break;
        case 'u':
          add(String.fromCharCode(((value ?? 0) + 65536) % 65536));
          skipFallback = format.skip;
          break;
        case 'emdash':
          add('—');
          break;
        case 'endash':
          add('–');
          break;
        case 'bullet':
          add('•');
          break;
        case 'lquote':
          add('‘');
          break;
        case 'rquote':
          add('’');
          break;
        case 'ldblquote':
          add('“');
          break;
        case 'rdblquote':
          add('”');
          break;
      }
    } else {
      i += 1;
      if (c === '\n' || c === '\r') continue;
      if (skipFallback > 0) skipFallback -= 1;
      else add(c);
    }
  }
  flushText();
  if (content.length) endParagraph();
  return documentOf(paragraphs);
}

export const readRtf = (bytes: Uint8Array): Promise<PMNode> =>
  // RTF is 7-bit ASCII with escapes; anything above that is Windows' encoding.
  Promise.resolve(rtfToDocument(new TextDecoder('windows-1252').decode(bytes)));
