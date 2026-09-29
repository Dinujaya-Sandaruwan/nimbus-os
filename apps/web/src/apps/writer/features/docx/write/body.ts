import type { Fragment, Node as PMNode } from 'prosemirror-model';

import { schema } from '../../../shared/model/schema';
import type { NumRef, ParaProps, RunProps } from '../../../shared/model/types';
import { el, escapeXml, val } from '../xml';

import type { WriteContext } from './context';
import { textBox } from './drawings';
import { pPr } from './properties';
import { paragraphRuns, run } from './runs';
import { table } from './tables';

/**
 * A story's blocks as WordprocessingML. A text box is anchored in the
 * paragraph after it, as Word anchors a shape in a paragraph; a table of
 * contents is a content control wrapped round a TOC field; a page break
 * is a paragraph holding the break.
 */

/** A paragraph as `w:p`, with markup to put ahead of its runs (a note's reference mark, a text box). */
export function paragraph(node: PMNode, context: WriteContext, lead = ''): string {
  const { style, props, num, mark } = node.attrs as {
    style: string;
    props: ParaProps;
    num: NumRef | null;
    mark: RunProps | null;
  };
  const properties = pPr(props, context.attrs.theme, {
    style: style === 'Normal' ? undefined : style,
    num,
    numId: num ? context.numIds.get(num.numId) : undefined,
    mark,
  });
  return `<w:p>${properties}${lead}${paragraphRuns(node, context)}</w:p>`;
}

const fieldChar = (type: string) => run('', el('w:fldChar', { 'w:fldCharType': type }));

/**
 * A table of contents: Word's gallery control round the title and the
 * entries, the TOC field starting at the first entry and ending after the last.
 */
function toc(node: PMNode, context: WriteContext): string {
  const children: PMNode[] = [];
  node.forEach((child) => children.push(child));
  const titled = children[0]?.attrs.style === 'TOCHeading' && children.length > 1;
  const title = titled ? children.shift() : undefined;
  const begin =
    fieldChar('begin') +
    run(
      '',
      `<w:instrText xml:space="preserve"> ${escapeXml(String(node.attrs.instr))} </w:instrText>`,
    ) +
    fieldChar('separate');
  const body = children
    .map((child, i) => {
      const last = i === children.length - 1;
      const written = paragraph(child, context, i === 0 ? begin : '');
      // The field ends in the last entry, after its runs.
      return last ? written.replace(/<\/w:p>$/, `${fieldChar('end')}</w:p>`) : written;
    })
    .join('');
  return el(
    'w:sdt',
    {},
    el(
      'w:sdtPr',
      {},
      el('w:docPartObj', {}, val('w:docPartGallery', 'Table of Contents'), el('w:docPartUnique')),
    ),
    el('w:sdtContent', {}, title && paragraph(title, context), body),
  );
}

/** A story's blocks: the body, a header, a cell, a text box or a note. */
export function blocks(content: Fragment, context: WriteContext): string {
  let out = '';
  // Text boxes waiting for the paragraph they're anchored in.
  let boxes = '';
  const flush = () => {
    if (boxes) out += `<w:p>${run('', boxes)}</w:p>`;
    boxes = '';
  };
  content.forEach((node) => {
    switch (node.type) {
      case schema.nodes.paragraph:
        out += paragraph(node, context, boxes && run('', boxes));
        boxes = '';
        return;
      case schema.nodes.text_box:
        boxes += textBox(node, context);
        return;
      case schema.nodes.table:
        flush();
        out += table(node, context);
        return;
      case schema.nodes.toc:
        flush();
        out += toc(node, context);
        return;
      case schema.nodes.page_break:
        out += `<w:p>${run('', boxes, '<w:br w:type="page"/>')}</w:p>`;
        boxes = '';
        return;
      default:
        flush();
    }
  });
  flush();
  return out;
}
