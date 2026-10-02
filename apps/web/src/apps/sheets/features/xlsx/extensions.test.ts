import { describe, expect, it } from 'vitest';

import { putCell } from '../../shared/model/cells';
import { createWorkbook } from '../../shared/model/workbook';
import type { XlsxExtension } from '../../shared/ooxml/extension';
import { attr, el, relAttr } from '../../shared/ooxml/xml';

import { readXlsx, writeXlsx } from './index';
import { unzipParts } from './testPackage';

const HYPERLINK = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink';
const URI = '{78C0D931-6437-407d-A8EE-F0AAD7539E65}';

/** A feature's share of the file, recording what it read. */
function testExtension(read: Record<string, unknown>): XlsxExtension {
  return {
    name: 'test',
    worksheet: {
      hyperlinks: {
        write: (ctx) =>
          el(
            'hyperlinks',
            {},
            el('hyperlink', {
              ref: 'A1',
              'r:id': ctx.addRel(HYPERLINK, 'https://example.com/?a=1&b=2', true),
            }),
          ),
        read: ([links], ctx) => {
          const link = links?.firstElementChild ?? null;
          read.link = ctx.rels.get(relAttr(link) ?? '')?.target;
          read.sheet = ctx.sheet.name;
        },
      },
      pageMargins: {
        write: () =>
          el('pageMargins', { left: 1, right: 1, top: 1, bottom: 1, header: 0, footer: 0 }),
        read: ([margins]) => {
          read.left = attr(margins ?? null, 'left');
        },
      },
      pageSetup: { write: () => el('pageSetup', { orientation: 'landscape' }) },
      conditionalFormatting: {
        write: (ctx) => {
          const dxf = ctx.addDxf(el('dxf', {}, el('font', {}, el('b'))));
          return el(
            'conditionalFormatting',
            { sqref: 'A1:A9' },
            el(
              'cfRule',
              { type: 'expression', dxfId: dxf, priority: 1 },
              el('formula', {}, 'A1>1'),
            ),
          );
        },
        read: (_elements, ctx) => {
          read.dxfs = ctx.dxfs.length;
        },
      },
    },
    worksheetExt: {
      [URI]: {
        write: () =>
          el(
            'ext',
            {
              uri: URI,
              'xmlns:x14': 'http://schemas.microsoft.com/office/spreadsheetml/2009/9/main',
            },
            el('x14:conditionalFormattings'),
          ),
        read: ([ext]) => {
          read.ext = ext?.firstElementChild?.localName;
        },
      },
    },
    workbook: {
      workbookProtection: {
        write: () => el('workbookProtection', { lockStructure: 1 }),
        read: ([protection], ctx) => {
          read.locked = attr(protection ?? null, 'lockStructure');
          read.firstSheet = ctx.sheetAt(0)?.name;
        },
      },
    },
    writePackage: (ctx) => {
      ctx.pkg.addPart('customXml/item1.xml', 'application/xml', '<data>kept</data>');
      ctx.pkg.addPart(
        'customXml/item2.xml',
        'application/xml',
        `<fmt id="${String(ctx.numFmtId?.('0.0" kg"'))}"/>`,
      );
    },
    readPackage: (ctx) => {
      read.custom = ctx.pkg.xml('customXml/item1.xml')?.documentElement.textContent;
      const id = Number(ctx.pkg.xml('customXml/item2.xml')?.documentElement.getAttribute('id'));
      read.numFmt = ctx.numFmtCode?.(id);
      read.builtin = ctx.numFmtCode?.(10);
    },
  };
}

describe('xlsx extensions', () => {
  it('write their elements in schema order and read them back', async () => {
    const workbook = createWorkbook();
    putCell(workbook.sheets[0]!, 0, 0, { value: 2 });
    workbook.sheets[0]!.merges.push({ top: 2, left: 0, bottom: 3, right: 0 });
    const bytes = writeXlsx(workbook, { extensions: [testExtension({})] });
    const parts = unzipParts(bytes);

    const sheet = parts['xl/worksheets/sheet1.xml']!;
    const order = [
      '<sheetData',
      '<mergeCells',
      '<conditionalFormatting',
      '<hyperlinks',
      '<pageMargins',
      '<pageSetup',
      '<extLst',
    ];
    const at = order.map((tag) => sheet.indexOf(tag));
    expect(at.every((index) => index >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(sheet.match(/<pageMargins/g)).toHaveLength(1);
    expect(sheet).toContain('<pageMargins left="1"');
    expect(parts['xl/worksheets/_rels/sheet1.xml.rels']).toContain(
      'Target="https://example.com/?a=1&amp;b=2" TargetMode="External"',
    );
    expect(parts['xl/workbook.xml']).toMatch(
      /<workbookPr[^>]*\/><workbookProtection lockStructure="1"\/><bookViews>/,
    );
    expect(parts['xl/styles.xml']).toContain('<dxfs count="1"><dxf><font><b/></font></dxf></dxfs>');
    expect(parts['customXml/item1.xml']).toBe('<data>kept</data>');

    const read: Record<string, unknown> = {};
    await readXlsx(bytes, { extensions: [testExtension(read)] });
    expect(read).toEqual({
      link: 'https://example.com/?a=1&b=2',
      sheet: 'Sheet1',
      left: '1',
      dxfs: 1,
      ext: 'conditionalFormattings',
      locked: '1',
      firstSheet: 'Sheet1',
      custom: 'kept',
      numFmt: '0.0" kg"',
      builtin: '0.00%',
    });
  });

  it('keep the core’s defaults when a hook writes nothing', () => {
    const quiet: XlsxExtension = {
      name: 'quiet',
      worksheet: { pageMargins: { write: () => null } },
    };
    const sheet = unzipParts(writeXlsx(createWorkbook(), { extensions: [quiet] }))[
      'xl/worksheets/sheet1.xml'
    ]!;
    expect(sheet).toContain('<pageMargins left="0.7"');
    expect(sheet).not.toContain('<extLst');
  });

  it('refuse to claim what the core writes', async () => {
    const greedy = { name: 'greedy', worksheet: { sheetData: {} } } as unknown as XlsxExtension;
    expect(() => writeXlsx(createWorkbook(), { extensions: [greedy] })).toThrow(/greedy/);
    await expect(readXlsx(writeXlsx(createWorkbook()), { extensions: [greedy] })).rejects.toThrow(
      /greedy/,
    );
  });
});
