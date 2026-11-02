import { describe, expect, it } from 'vitest';

import type { Hyperlink } from '../../shared/model/hyperlink';
import { createWorkbook } from '../../shared/model/workbook';
import type { SheetReadContext, SheetWriteContext } from '../../shared/ooxml/extension';
import type { Rel } from '../../shared/ooxml/package';
import { join, kids, NS, parseXml } from '../../shared/ooxml/xml';

import { linksXlsx, REL_HYPERLINK } from './xlsx';

const hook = linksXlsx.worksheet!.hyperlinks!;

function roundTrip(links: Hyperlink[]) {
  const workbook = createWorkbook();
  const sheet = workbook.sheets[0]!;
  sheet.hyperlinks = links;
  const rels = new Map<string, Rel>();
  const addRel = (type: string, target: string, external = false) => {
    const id = `rId${rels.size + 1}`;
    rels.set(id, { id, type, target, external });
    return id;
  };
  const xml = join([
    hook.write!({ workbook, sheet, index: 0, addRel } as unknown as SheetWriteContext),
  ]);
  const root = parseXml(
    `<worksheet xmlns="${NS.main}" xmlns:r="${NS.r}">${xml}</worksheet>`,
  )!.documentElement;
  const target = createWorkbook().sheets[0]!;
  hook.read!(kids(root, 'hyperlinks'), { sheet: target, rels } as unknown as SheetReadContext);
  return { xml, rels: [...rels.values()], links: target.hyperlinks };
}

describe('links in .xlsx', () => {
  it('round-trips web, file, e-mail and in-workbook links', () => {
    const links: Hyperlink[] = [
      { range: { top: 0, left: 0, bottom: 0, right: 0 }, address: 'https://a.test/?x=1&y=2' },
      {
        range: { top: 1, left: 0, bottom: 2, right: 1 },
        address: '/Users/me/My Report.xlsx',
        tooltip: 'The report',
      },
      { range: { top: 3, left: 0, bottom: 3, right: 0 }, address: 'mailto:a@b.test?subject=Hi' },
      { range: { top: 4, left: 0, bottom: 4, right: 0 }, location: "'Q1 Sales'!B2" },
    ];
    const { xml, rels, links: read } = roundTrip(links);
    expect(xml).toContain('<hyperlink ref="A2:B3" r:id="rId2" tooltip="The report"/>');
    expect(xml).toContain(`<hyperlink ref="A5" location="'Q1 Sales'!B2"/>`);
    expect(rels.map((rel) => [rel.type, rel.target, rel.external])).toEqual([
      [REL_HYPERLINK, 'https://a.test/?x=1&y=2', true],
      [REL_HYPERLINK, 'file:///Users/me/My%20Report.xlsx', true],
      [REL_HYPERLINK, 'mailto:a@b.test?subject=Hi', true],
    ]);
    expect(read).toEqual(links);
  });

  it('writes nothing for a sheet without links, and skips links that go nowhere', () => {
    expect(roundTrip([]).xml).toBe('');
    const root = parseXml(
      `<worksheet xmlns="${NS.main}"><hyperlinks><hyperlink ref="A1"/><hyperlink location="A1"/></hyperlinks></worksheet>`,
    )!.documentElement;
    const sheet = createWorkbook().sheets[0]!;
    hook.read!(kids(root, 'hyperlinks'), { sheet, rels: new Map() } as unknown as SheetReadContext);
    expect(sheet.hyperlinks).toBeUndefined();
  });
});
