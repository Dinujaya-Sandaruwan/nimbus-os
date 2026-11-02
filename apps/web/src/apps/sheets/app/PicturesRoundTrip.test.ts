import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';

import { placePicture } from '../features/pictures/commands';
import { createChartOfKind, chartKind } from '../features/charts/chartKinds';
import { rectAnchor } from '../shared/model/anchor';
import { createWorkbook } from '../shared/model/workbook';
import { createSheetsStore } from '../shared/store/store';
import { FILE_FORMATS } from './fileFormats';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 4, 5, 6]);

describe('pictures in an Excel file', () => {
  it('survive writing and reading, beside a chart', async () => {
    const workbook = createWorkbook();
    const store = createSheetsStore(workbook);
    placePicture(store, { name: 'logo.png', mime: 'image/png', data: PNG, width: 100, height: 50 });
    placePicture(store, { name: 'me.jpg', mime: 'image/jpeg', data: JPEG, width: 30, height: 30 });
    const sheet = workbook.sheets[0];
    if (!sheet) throw new Error('no sheet');
    sheet.pictures = sheet.pictures?.map((each, at) =>
      at === 0 ? { ...each, description: 'Our logo' } : each,
    );
    const spec = chartKind('clustered-column');
    if (!spec) throw new Error('no such chart');
    sheet.charts = [
      createChartOfKind(1, rectAnchor(sheet, { x: 400, y: 0, width: 200, height: 100 }), spec, [
        { values: { ref: 'Sheet1!$A$1:$A$2' } },
      ]),
    ];

    const bytes = FILE_FORMATS.writeXlsx(workbook);
    const files = unzipSync(bytes);
    expect(Array.from(files['xl/media/image1.png'] ?? [])).toEqual(Array.from(PNG));
    expect(Array.from(files['xl/media/image1.jpeg'] ?? [])).toEqual(Array.from(JPEG));
    const types = strFromU8(files['[Content_Types].xml'] ?? new Uint8Array());
    expect(types).toContain('image/png');
    const drawing = strFromU8(files['xl/drawings/drawing1.xml'] ?? new Uint8Array());
    const doc = new DOMParser().parseFromString(drawing, 'application/xml');
    expect(doc.querySelector('parsererror')).toBeNull();
    expect(doc.getElementsByTagName('xdr:pic')).toHaveLength(2);
    expect(doc.getElementsByTagName('xdr:graphicFrame')).toHaveLength(1);
    const ids = Array.from(doc.getElementsByTagName('xdr:cNvPr')).map((n) => n.getAttribute('id'));
    expect(new Set(ids).size).toBe(3);
    const rels = strFromU8(files['xl/drawings/_rels/drawing1.xml.rels'] ?? new Uint8Array());
    expect(rels).toContain('media/image1.png');

    const { workbook: back } = await FILE_FORMATS.readXlsx(bytes);
    const [logo, photo] = back.sheets[0]?.pictures ?? [];
    expect(logo).toMatchObject({ name: 'logo.png', mime: 'image/png', description: 'Our logo' });
    expect(Array.from(logo?.data ?? [])).toEqual(Array.from(PNG));
    expect(logo?.anchor).toEqual(sheet.pictures?.[0]?.anchor);
    expect(photo?.mime).toBe('image/jpeg');
    expect(back.sheets[0]?.charts).toHaveLength(1);
  });
});
