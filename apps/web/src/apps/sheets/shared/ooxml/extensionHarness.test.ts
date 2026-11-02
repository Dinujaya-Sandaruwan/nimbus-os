import { describe, expect, it } from 'vitest';

import { putCell } from '../model/cells';
import { addSheet, createWorkbook } from '../model/workbook';

import type { XlsxExtension } from './extension';
import { roundTrip } from './extensionHarness';
import { attr, el, relAttr } from './xml';

const TABLE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/table';

describe('extension harness', () => {
  it('reads back what hooks wrote: elements, parts, relationships and dxfs', () => {
    const workbook = createWorkbook();
    addSheet(workbook, 'Data');
    putCell(workbook.sheets[1]!, 0, 0, { value: 'Region' });
    const seen: string[] = [];
    const extension: XlsxExtension = {
      name: 'test',
      worksheet: {
        tableParts: {
          write: (ctx) => {
            if (ctx.sheet.name !== 'Data') return undefined;
            const path = ctx.pkg.freePath('xl/tables/table', '.xml');
            ctx.pkg.addPart(path, 'application/xml', el('table', { name: 'Table1' }));
            const dxf = ctx.addDxf(el('dxf', {}, el('font', {}, el('b'))));
            return el(
              'tableParts',
              { count: dxf + 1 },
              el('tablePart', { 'r:id': ctx.addRel(TABLE, path) }),
            );
          },
          read: ([parts], ctx) => {
            const rel = ctx.rels.get(relAttr(parts?.firstElementChild) ?? '');
            const table = ctx.pkg.xml(rel?.target ?? '')?.documentElement;
            seen.push(`${ctx.sheet.name}:${attr(table, 'name') ?? ''}:${String(ctx.dxfs.length)}`);
            seen.push(ctx.sheet.cells.get(0)?.get(0)?.value as string);
          },
        },
      },
    };
    const { file, workbook: copy } = roundTrip(workbook, [extension]);
    expect(file.sheets[0]).not.toContain('tableParts');
    expect(file.sheets[1]).toContain('<tableParts count="1">');
    expect([...file.parts.keys()]).toEqual(['xl/tables/table1.xml']);
    expect(seen).toEqual(['Data:Table1:1', 'Region']);
    expect(copy.sheets.map((sheet) => sheet.name)).toEqual(['Sheet1', 'Data']);
  });
});
