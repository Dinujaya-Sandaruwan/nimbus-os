import { describe, expect, it } from 'vitest';

import { createSheet } from '../model/sheet';
import { createWorkbook } from '../model/workbook';

import {
  anchorObject,
  anchorXml,
  drawingsXlsx,
  NS_XDR,
  readAnchorPosition,
  type DrawingContributor,
} from './drawing';
import type { SheetReadContext, SheetWriteContext } from './extension';
import type { PackageReader, PackageWriter, Rel } from './package';
import { el, parseXml } from './xml';

const ANCHOR = {
  from: { row: 1, col: 2, rowOffset: 4, colOffset: 10 },
  to: { row: 15, col: 9, rowOffset: 0, colOffset: 32 },
};

/** A package kept in memory, as the xlsx writer and reader would see it. */
function memoryPackage() {
  const parts = new Map<string, string>();
  const rels = new Map<string, Map<string, Rel>>();
  const writer: PackageWriter = {
    addPart: (path, _type, data) => parts.set(path, String(data)),
    addDefault: () => undefined,
    freePath: (prefix, suffix) => {
      let n = 1;
      while (parts.has(`${prefix}${String(n)}${suffix}`)) n++;
      return `${prefix}${String(n)}${suffix}`;
    },
    addRel: (from, type, target, external = false) => {
      const map = rels.get(from) ?? new Map<string, Rel>();
      rels.set(from, map);
      const id = `rId${String(map.size + 1)}`;
      map.set(id, { id, type, target, external });
      return id;
    },
  };
  const reader: PackageReader = {
    xml: (path) => {
      const source = parts.get(path);
      return source === undefined ? null : parseXml(source);
    },
    bytes: () => undefined,
    rels: (path) => rels.get(path) ?? new Map<string, Rel>(),
    paths: () => [...parts.keys()],
  };
  return { parts, rels, writer, reader };
}

const shape = (id: number, name: string) =>
  el(
    'xdr:sp',
    {},
    el('xdr:nvSpPr', {}, el('xdr:cNvPr', { id, name }), el('xdr:cNvSpPr')),
    el('xdr:spPr'),
  );

describe('drawing anchors', () => {
  it('writes and reads a two-cell anchor in EMUs', () => {
    const xml = anchorXml({ ...ANCHOR, editAs: 'oneCell' }, shape(3, 'Rectangle 2'));
    const doc = parseXml(`<xdr:wsDr xmlns:xdr="${NS_XDR}">${xml}</xdr:wsDr>`);
    const anchor = doc?.documentElement.firstElementChild;
    if (!anchor) throw new Error('no anchor');
    expect(xml).toContain('<xdr:colOff>95250</xdr:colOff>');
    const ctx = { sheet: createSheet(1, 'Sheet1') } as SheetReadContext;
    expect(readAnchorPosition(anchor, ctx)).toEqual({ ...ANCHOR, editAs: 'oneCell' });
    expect(anchorObject(anchor)).toEqual({ id: 3, name: 'Rectangle 2' });
  });

  it('turns a one-cell anchor size into a second corner', () => {
    const doc = parseXml(
      `<xdr:wsDr xmlns:xdr="${NS_XDR}"><xdr:oneCellAnchor><xdr:from><xdr:col>1</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>2</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="${String(128 * 9525)}" cy="${String(40 * 9525)}"/></xdr:oneCellAnchor></xdr:wsDr>`,
    );
    const anchor = doc?.documentElement.firstElementChild;
    if (!anchor) throw new Error('no anchor');
    const position = readAnchorPosition(anchor, { sheet: createSheet(1, 'S') } as SheetReadContext);
    // Default columns are 64px and rows 20px.
    expect(position.to).toEqual({ col: 3, colOffset: 0, row: 4, rowOffset: 0 });
    expect(position.editAs).toBe('oneCell');
  });
});

describe('drawingsXlsx', () => {
  it('puts every contributor anchor in one part, in id order, and offers them back', () => {
    const pkg = memoryPackage();
    const workbook = createWorkbook();
    const sheet = workbook.sheets[0];
    if (!sheet) throw new Error('no sheet');
    const contributor = (name: string, ids: number[], taken: number[]): DrawingContributor => ({
      name,
      writeAnchors: (ctx) =>
        ids.map((id) => {
          ctx.addDrawingRel('urn:test', `xl/media/${name}${String(id)}.bin`);
          return { id, markup: anchorXml(ANCHOR, shape(id, `${name} ${String(id)}`)) };
        }),
      readAnchor: (anchor) => {
        const { id, name: objectName } = anchorObject(anchor);
        if (!objectName?.startsWith(name) || id === undefined) return false;
        taken.push(id);
        return true;
      },
    });
    const charts: number[] = [];
    const pictures: number[] = [];
    const extension = drawingsXlsx([
      contributor('Chart', [4, 2], charts),
      contributor('Picture', [3], pictures),
    ]);
    const hook = extension.worksheet?.drawing;
    const sheetPath = 'xl/worksheets/sheet1.xml';
    const markup = hook?.write?.({
      workbook,
      sheet,
      index: 0,
      pkg: pkg.writer,
      path: sheetPath,
      addRel: (type: string, target: string) => pkg.writer.addRel(sheetPath, type, target),
    } as unknown as SheetWriteContext);
    expect(markup).toBe('<drawing r:id="rId1"/>');
    const drawing = pkg.parts.get('xl/drawings/drawing1.xml') ?? '';
    expect(drawing.indexOf('Chart 2')).toBeLessThan(drawing.indexOf('Picture 3'));
    expect(drawing.indexOf('Picture 3')).toBeLessThan(drawing.indexOf('Chart 4'));
    expect(pkg.rels.get('xl/drawings/drawing1.xml')?.size).toBe(3);

    const element = parseXml(`<drawing xmlns:r="urn:r-relationships" r:id="rId1"/>`);
    hook?.read?.([element!.documentElement], {
      workbook,
      sheet,
      pkg: pkg.reader,
      path: sheetPath,
      rels: pkg.reader.rels(sheetPath),
    } as SheetReadContext);
    expect(charts).toEqual([2, 4]);
    expect(pictures).toEqual([3]);
  });

  it('leaves the drawing out of a sheet with no objects', () => {
    const pkg = memoryPackage();
    const workbook = createWorkbook();
    const extension = drawingsXlsx([{ name: 'Chart', writeAnchors: () => [] }]);
    const markup = extension.worksheet?.drawing?.write?.({
      workbook,
      sheet: workbook.sheets[0]!,
      index: 0,
      path: 'xl/worksheets/sheet1.xml',
      pkg: pkg.writer,
      addRel: () => 'rId1',
    } as unknown as SheetWriteContext);
    expect(markup).toBeNull();
    expect(pkg.parts.size).toBe(0);
  });
});
