import type { Node as PMNode } from 'prosemirror-model';

import { schema } from '../../../shared/model/schema';
import type { NumRef } from '../../../shared/model/types';
import { childVal, find, findAll, isName, kid, kids } from '../xml';

import type { ReadContext } from './context';
import { readParagraph } from './properties';
import { readInline } from './runs';
import { readTable } from './tables';

/**
 * A story's blocks back to Writer's: paragraphs, split where a page
 * breaks inside them; tables; and a table of contents from the content
 * control Word keeps one in. A text box comes out before the paragraph
 * it was anchored in, and a section ending on a new page leaves a page
 * break, as Writer has one section.
 */

const { paragraph: paragraphType, page_break, toc: tocType } = schema.nodes;

/** The list a paragraph is in, its own or its style's; none when Word's id names no list. */
function listOf(num: NumRef | undefined, style: string, context: ReadContext): NumRef | null {
  const ref = num ?? context.styleLists.get(style);
  if (!ref || !context.lists.has(ref.numId)) return null;
  return { numId: ref.numId, level: Math.min(Math.max(ref.level, 0), 8) };
}

function readParagraphBlocks(p: Element, context: ReadContext): PMNode[] {
  const pPr = kid(p, 'w:pPr');
  const read = readParagraph(pPr);
  const { segments, boxes } = readInline(p, context);
  const empty = segments.every((segment) => !segment.length);
  // The paragraph Writer adds to hold text boxes that have no paragraph after them.
  if (!pPr && boxes.length && empty) return boxes;

  const style = read.style ?? 'Normal';
  const attrs = {
    style,
    props: read.props,
    num: listOf(read.num, style, context),
    mark: read.mark ?? null,
  };
  const out: PMNode[] = [...boxes];
  segments.forEach((segment, i) => {
    if (i > 0) out.push(page_break.create());
    if (segment.length || segments.length === 1) out.push(paragraphType.create(attrs, segment));
  });
  const section = kid(pPr, 'w:sectPr');
  const type = childVal(section, 'w:type') ?? 'nextPage';
  if (section && type !== 'continuous' && type !== 'nextColumn') out.push(page_break.create());
  return out;
}

const isToc = (sdt: Element) =>
  childVal(find(kid(sdt, 'w:sdtPr'), 'w:docPartObj'), 'w:docPartGallery') === 'Table of Contents';

/** A table of contents' field, as Word wrote it and Writer will write it back. */
function tocInstr(content: Element): string | null {
  const text = findAll(content, 'w:instrText')
    .map((node) => node.textContent)
    .join('');
  const match = /\bTOC\b[^]*/.exec(text);
  return match ? match[0].trim() : null;
}

function readSdt(sdt: Element, context: ReadContext): PMNode[] {
  const content = kid(sdt, 'w:sdtContent');
  if (!content) return [];
  const instr = isToc(sdt) ? tocInstr(content) : null;
  if (!instr) return readBlocks(kids(content), context);
  const blocks = readBlocks(kids(content), { ...context, inToc: true });
  const paragraphs = blocks.filter((node) => node.type === paragraphType);
  if (!paragraphs.length) return blocks;
  const levels = /\\o\s+"\d+-(\d+)"/.exec(instr);
  return [
    tocType.create(
      { levels: levels ? Number(levels[1]) : 3, links: /\\h\b/.test(instr), instr },
      paragraphs,
    ),
  ];
}

/** Blocks of a story: the body, a header, a cell, a text box or a note. */
export function readBlocks(elements: Element[], context: ReadContext): PMNode[] {
  const out: PMNode[] = [];
  for (const node of elements) {
    if (isName(node, 'w:p')) out.push(...readParagraphBlocks(node, context));
    else if (isName(node, 'w:tbl')) out.push(readTable(node, context));
    else if (isName(node, 'w:sdt')) out.push(...readSdt(node, context));
    else if (isName(node, 'w:customXml') || isName(node, 'w:ins'))
      out.push(...readBlocks(kids(node), context));
    else if (isName(node, 'mc:AlternateContent')) {
      const branch = kid(node, 'mc:Choice') ?? kid(node, 'mc:Fallback');
      out.push(...readBlocks(kids(branch), context));
    }
  }
  return out;
}

/** The body's blocks, without the section that ends it. */
export function readBody(body: Element | undefined, context: ReadContext): PMNode[] {
  const blocks = readBlocks(
    kids(body).filter((node) => !isName(node, 'w:sectPr')),
    context,
  );
  // A document ending in a section break keeps no page break after its last page.
  while (blocks[blocks.length - 1]?.type === page_break) blocks.pop();
  return blocks.length ? blocks : [paragraphType.create()];
}

/** The section the body ends in, which sets Writer's page. */
export const sectionOf = (body: Element | undefined): Element | undefined =>
  kids(body, 'w:sectPr').pop();
