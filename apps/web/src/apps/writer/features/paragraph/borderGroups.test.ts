import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';
import type { Border, ParaProps } from '../../shared/model/types';

import { borderDecorations } from './borderGroups';

const line: Border = { style: 'single', width: 0.5, color: 'auto', space: 1 };
const box = { top: line, bottom: line, left: line, right: line, between: line };

function docOf(...paragraphs: ParaProps[]) {
  const blank = createDocument({ locale: 'en-US' });
  return blank.type.create(
    blank.attrs,
    paragraphs.map((props) => schema.nodes.paragraph.create({ props }, schema.text('Text'))),
  );
}

/** The joining style each paragraph gets, in order ('' for none). */
function styles(doc: ReturnType<typeof docOf>): string[] {
  const set = borderDecorations(doc);
  const out: string[] = [];
  doc.forEach((node, offset) => {
    const found = set.find(offset, offset + node.nodeSize).find((deco) => deco.from === offset);
    out.push((found?.spec as { style?: string } | undefined)?.style ?? '');
  });
  return out;
}

describe('border groups', () => {
  it('joins paragraphs with the same borders into one box', () => {
    const [first, middle, last] = styles(
      docOf({ borders: box, spaceAfter: 6 }, { borders: box, spaceAfter: 6 }, { borders: box }),
    );
    expect(first).toContain('border-bottom: none');
    expect(first).toContain('padding-bottom: 6pt');
    expect(first).not.toContain('border-top');
    expect(first).toContain('margin-left: -1.5pt');
    expect(middle).toContain('border-top: 0.5pt solid');
    expect(middle).toContain('margin-top: 0');
    expect(middle).toContain('border-bottom: none');
    expect(last).toContain('border-top: 0.5pt solid');
    expect(last).not.toContain('border-bottom');
  });

  it('draws no line between them without a between border', () => {
    const outside = { top: line, bottom: line, left: line, right: line };
    const [, second] = styles(docOf({ borders: outside }, { borders: outside }));
    expect(second).toContain('border-top: none');
  });

  it('keeps paragraphs with other borders or indents apart', () => {
    const lines = { top: line, bottom: line };
    expect(styles(docOf({ borders: lines }, {}, { borders: lines }))).toEqual(['', '', '']);
    expect(styles(docOf({ borders: lines }, { borders: { bottom: line } }))).toEqual(['', '']);
    expect(styles(docOf({ borders: lines }, { borders: lines, indentLeft: 36 }))).toEqual(['', '']);
  });

  it('stands side borders out into the margin, clear of the text', () => {
    const wide = { ...line, width: 1, space: 4 };
    const [single] = styles(docOf({ borders: { left: wide, right: line }, indentLeft: 36 }));
    expect(single).toBe('margin-left: 31pt; margin-right: -1.5pt');
  });
});
