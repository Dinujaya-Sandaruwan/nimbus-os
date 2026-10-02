import type { Mark, Node as PMNode } from 'prosemirror-model';

import { createDocument, docAttrs } from '../../../shared/model/document';
import { schema } from '../../../shared/model/schema';
import type { DocProperties, ParaProps } from '../../../shared/model/types';

import { joiner, type PdfLayout, type PdfParagraph, type PdfSpan } from './layout';

/**
 * Reflowed PDF paragraphs as a Writer document: each keeps the PDF's
 * fonts, sizes, weight and slant as direct formatting, and its indents,
 * alignment and spacing, so the pages look as they did.
 */

const marksOf = (span: PdfSpan): Mark[] => {
  const marks = [
    schema.marks.font.create({ family: span.font.family }),
    schema.marks.size.create({ pt: Math.round(span.size * 2) / 2 }),
  ];
  if (span.font.bold) marks.push(schema.marks.bold.create());
  if (span.font.italic) marks.push(schema.marks.italic.create());
  return marks;
};

/** A span's text as text nodes, with its tabs as tab nodes. */
function inline(span: PdfSpan): PMNode[] {
  const marks = marksOf(span);
  return span.text.split('\t').flatMap((part, index) => {
    const nodes: PMNode[] = index ? [schema.nodes.tab.create(null, null, marks)] : [];
    const text = part.replace(/\s+/g, ' ');
    if (text) nodes.push(schema.text(text, marks));
    return nodes;
  });
}

function paragraphNode(paragraph: PdfParagraph): PMNode {
  const spans = paragraph.lines.flatMap((line, index) => {
    const last = paragraph.lines[index + 1] ? joiner(line) : '';
    const end = line.spans.at(-1);
    if (!end || !last) return line.spans;
    return [...line.spans.slice(0, -1), { ...end, text: end.text + last }];
  });
  const props: ParaProps = {
    spaceBefore: paragraph.spaceBefore,
    spaceAfter: 0,
    line: paragraph.line,
    lineRule: 'atLeast',
  };
  if (paragraph.align !== 'left') props.align = paragraph.align;
  if (paragraph.indentLeft) props.indentLeft = paragraph.indentLeft;
  if (paragraph.indentFirst) props.indentFirst = paragraph.indentFirst;
  if (paragraph.pageBreakBefore) props.pageBreakBefore = true;
  if (paragraph.outlineLevel !== null) props.outlineLevel = paragraph.outlineLevel;
  return schema.nodes.paragraph.create({ style: 'Normal', props }, spans.flatMap(inline));
}

export interface PdfInfo {
  width: number;
  height: number;
  properties: DocProperties;
}

export function buildDocument(layout: PdfLayout, info: PdfInfo): PMNode {
  const blank = createDocument();
  const attrs = docAttrs(blank);
  const page = {
    ...attrs.page,
    width: info.width,
    height: info.height,
    orientation: info.width > info.height ? ('landscape' as const) : ('portrait' as const),
  };
  if (layout.margins) {
    const margins = { ...page.margins, ...layout.margins };
    margins.header = Math.min(margins.header, margins.top / 2);
    margins.footer = Math.min(margins.footer, margins.bottom / 2);
    page.margins = margins;
  }
  const content = layout.paragraphs.map(paragraphNode);
  const doc = blank.type.create(
    { ...blank.attrs, page, properties: { ...attrs.properties, ...info.properties } },
    content.length ? content : blank.content,
  );
  doc.check();
  return doc;
}
