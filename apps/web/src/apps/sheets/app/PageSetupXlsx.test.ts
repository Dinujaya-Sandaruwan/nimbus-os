import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';

import { DEFAULT_PAGE_SETUP, type SheetPageSetup } from '../shared/model/pageSetup';
import { createWorkbook } from '../shared/model/workbook';
import { readXlsx, writeXlsx } from '../features/xlsx';

import {
  pageSetupXlsx,
  parseSections,
  writeSections,
} from '../features/pageSetup/xlsx/pageSetupXml';

const extensions = [pageSetupXlsx];

function save(setup: Partial<SheetPageSetup>, breaks?: { rows: number[]; cols: number[] }) {
  const workbook = createWorkbook();
  const sheet = workbook.sheets[0]!;
  sheet.name = 'My Budget';
  sheet.pageSetup = { ...DEFAULT_PAGE_SETUP, ...setup };
  sheet.pageBreaks = breaks;
  const bytes = writeXlsx(workbook, { extensions });
  const files = unzipSync(bytes);
  return { bytes, xml: (path: string) => strFromU8(files[path]!) };
}

describe('page setup in .xlsx', () => {
  it('writes the elements Excel reads', () => {
    const { xml } = save(
      {
        paper: 'a4',
        orientation: 'landscape',
        fitTo: { wide: 1, tall: 0 },
        gridlines: true,
        centerHorizontally: true,
        margins: { top: 1, bottom: 1, left: 0.5, right: 0.5, header: 0.3, footer: 0.3 },
        footer: { left: '', center: 'Page &P of &N', right: 'A & B'.replace('&', '&&') },
        printArea: { top: 0, left: 0, bottom: 9, right: 3 },
        titleRows: { first: 0, last: 1 },
        titleCols: { first: 0, last: 0 },
      },
      { rows: [20], cols: [5] },
    );
    const sheet = xml('xl/worksheets/sheet1.xml');
    expect(sheet).toContain('<pageSetUpPr fitToPage="1"/>');
    expect(sheet).toContain('paperSize="9"');
    expect(sheet).toContain('orientation="landscape"');
    expect(sheet).toContain('fitToHeight="0"');
    expect(sheet).toContain('gridLines="1"');
    expect(sheet).toContain('<pageMargins top="1"');
    expect(sheet).toContain(
      '<oddFooter>&amp;CPage &amp;P of &amp;N&amp;RA &amp;&amp; B</oddFooter>',
    );
    expect(sheet).toContain('<brk id="20" max="16383" man="1"/>');
    expect(sheet).toContain('<brk id="5" max="1048575" man="1"/>');
    // The schema's order: margins, then setup, then header and footer, then breaks.
    expect(sheet.indexOf('<printOptions')).toBeLessThan(sheet.indexOf('<pageMargins'));
    expect(sheet.indexOf('<pageMargins')).toBeLessThan(sheet.indexOf('<pageSetup'));
    expect(sheet.indexOf('<pageSetup')).toBeLessThan(sheet.indexOf('<headerFooter'));
    expect(sheet.indexOf('<headerFooter')).toBeLessThan(sheet.indexOf('<rowBreaks'));
    const book = xml('xl/workbook.xml');
    expect(book).toContain(
      '<definedName name="_xlnm.Print_Area" localSheetId="0">\'My Budget\'!$A$1:$D$10</definedName>',
    );
    expect(book).toContain(
      '<definedName name="_xlnm.Print_Titles" localSheetId="0">\'My Budget\'!$A:$A,\'My Budget\'!$1:$2</definedName>',
    );
  });

  it('reads back everything it writes', async () => {
    const setup: Partial<SheetPageSetup> = {
      paper: 'legal',
      orientation: 'landscape',
      scale: 80,
      firstPageNumber: 3,
      pageOrder: 'overThenDown',
      gridlines: true,
      headings: true,
      centerVertically: true,
      header: { left: '&F', center: '', right: '&D' },
      footer: { left: '', center: '&P', right: '' },
      differentFirst: true,
      firstHeader: { left: 'Cover', center: '', right: '' },
      printArea: { top: 1, left: 1, bottom: 9, right: 3 },
      titleRows: { first: 0, last: 0 },
      blackAndWhite: true,
      comments: 'atEnd',
      errors: 'na',
    };
    const { bytes } = save(setup, { rows: [20, 40], cols: [] });
    const { workbook } = await readXlsx(bytes, { extensions });
    const back = workbook.sheets[0]!;
    expect(back.pageSetup).toEqual({ ...DEFAULT_PAGE_SETUP, ...setup });
    expect(back.pageBreaks).toEqual({ rows: [20, 40], cols: [] });
    expect(workbook.names).toEqual([]);
  });

  it('keeps Fit to, and an automatic height', async () => {
    const { bytes } = save({ fitTo: { wide: 2, tall: 0 } });
    expect((await readXlsx(bytes, { extensions })).workbook.sheets[0]!.pageSetup?.fitTo).toEqual({
      wide: 2,
      tall: 0,
    });
  });

  it('writes nothing extra for a sheet with no page setup', () => {
    const workbook = createWorkbook();
    const files = unzipSync(writeXlsx(workbook, { extensions }));
    const sheet = strFromU8(files['xl/worksheets/sheet1.xml']!);
    expect(sheet).not.toContain('<pageSetup');
    expect(sheet).toContain('<pageMargins');
    expect(sheet).not.toContain('<headerFooter');
  });

  it('splits header and footer sections, and leaves && alone', () => {
    expect(parseSections('&LA && B&C&P&RRight')).toEqual({
      left: 'A && B',
      center: '&P',
      right: 'Right',
    });
    expect(parseSections('Plain')).toEqual({ left: '', center: 'Plain', right: '' });
    expect(writeSections({ left: 'x', center: '', right: 'y' })).toBe('&Lx&Ry');
  });
});
