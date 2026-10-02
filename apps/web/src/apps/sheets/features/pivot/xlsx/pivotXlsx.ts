import type { DateSystem } from '../../../shared/format/dates';
import type { PivotCache } from '../../../shared/model/pivot';
import type { Workbook } from '../../../shared/model/workbook';
import type { WorkbookReadContext, XlsxExtension } from '../../../shared/ooxml/extension';
import { el, kid, kids, numAttr, relAttr } from '../../../shared/ooxml/xml';
import { renderOf } from '../query';
import { cacheDefinitionXml, cacheRecordsXml, readCache } from './cacheXml';
import {
  CT_CACHE_DEFINITION,
  CT_CACHE_RECORDS,
  CT_PIVOT_TABLE,
  isRelType,
  REL_CACHE_DEFINITION,
  REL_CACHE_RECORDS,
  REL_PIVOT_TABLE,
} from './common';
import { readTable, tableDefinitionXml } from './tableXml';

const systemOf = (workbook: Workbook): DateSystem => (workbook.date1904 ? 1904 : 1900);

/** Each cache's definition part, by cache id, as the workbook hook wrote them. */
const written = new WeakMap<Workbook, Map<number, string>>();

const GENERAL = () => 0;

function readCaches(elements: Element[], ctx: WorkbookReadContext) {
  const caches: PivotCache[] = [];
  for (const node of kids(elements[0], 'pivotCache')) {
    const id = numAttr(node, 'cacheId');
    const rel = ctx.rels.get(relAttr(node) ?? '');
    const definition = rel ? ctx.pkg.xml(rel.target)?.documentElement : undefined;
    if (id === undefined || !rel || !definition) continue;
    const recordsRel = ctx.pkg.rels(rel.target).get(relAttr(definition) ?? '');
    const records = recordsRel ? ctx.pkg.xml(recordsRel.target)?.documentElement : undefined;
    const numFmtCode = ctx.numFmtCode ?? (() => undefined);
    caches.push(readCache(id, definition, records, systemOf(ctx.workbook), numFmtCode));
  }
  if (caches.length) ctx.workbook.pivotCaches = caches;
}

function readTables(ctx: WorkbookReadContext) {
  const caches = ctx.workbook.pivotCaches ?? [];
  if (!caches.length) return;
  const root = ctx.pkg.xml(ctx.path)?.documentElement;
  kids(kid(root, 'sheets'), 'sheet').forEach((node, at) => {
    const sheet = ctx.sheetAt(at);
    const rel = ctx.rels.get(relAttr(node) ?? '');
    if (!sheet || !rel) return;
    for (const tableRel of ctx.pkg.rels(rel.target).values()) {
      if (!isRelType(tableRel.type, REL_PIVOT_TABLE)) continue;
      const definition = ctx.pkg.xml(tableRel.target)?.documentElement;
      const cache = caches.find((c) => c.id === numAttr(definition, 'cacheId'));
      if (!definition || !cache) continue;
      const numFmtCode = ctx.numFmtCode ?? (() => undefined);
      const table = readTable(cache, definition, systemOf(ctx.workbook), numFmtCode);
      (sheet.pivotTables ??= []).push(table);
    }
  });
}

/**
 * PivotTables in `.xlsx` files: each cache as a `pivotCacheDefinition` with
 * its `pivotCacheRecords`, listed in the workbook's `pivotCaches`, and each
 * PivotTable as a `pivotTableDefinition` part of its sheet. Files are
 * written to refresh on opening, so Excel lays the tables out itself.
 */
export const pivotXlsx: XlsxExtension = {
  name: 'pivot',
  workbook: {
    pivotCaches: {
      read: readCaches,
      write: (ctx) => {
        const caches = ctx.workbook.pivotCaches ?? [];
        if (!caches.length) return undefined;
        const paths = new Map<number, string>();
        written.set(ctx.workbook, paths);
        const system = systemOf(ctx.workbook);
        const numFmtId = ctx.numFmtId ?? GENERAL;
        const entries = caches.map((cache) => {
          const path = ctx.pkg.freePath('xl/pivotCache/pivotCacheDefinition', '.xml');
          const records = path.replace('pivotCacheDefinition', 'pivotCacheRecords');
          const recordsId = ctx.pkg.addRel(path, REL_CACHE_RECORDS, records);
          ctx.pkg.addPart(
            path,
            CT_CACHE_DEFINITION,
            cacheDefinitionXml(cache, recordsId, system, numFmtId),
          );
          ctx.pkg.addPart(records, CT_CACHE_RECORDS, cacheRecordsXml(cache));
          paths.set(cache.id, path);
          return el('pivotCache', {
            cacheId: cache.id,
            'r:id': ctx.addRel(REL_CACHE_DEFINITION, path),
          });
        });
        return el('pivotCaches', {}, entries);
      },
    },
  },
  writePackage: (ctx) => {
    const paths = written.get(ctx.workbook);
    if (!paths) return;
    const system = systemOf(ctx.workbook);
    const numFmtId = ctx.numFmtId ?? GENERAL;
    ctx.workbook.sheets.forEach((sheet, index) => {
      const sheetPath = `xl/worksheets/sheet${String(index + 1)}.xml`;
      for (const table of sheet.pivotTables ?? []) {
        const cache = ctx.workbook.pivotCaches?.find((c) => c.id === table.cacheId);
        const cachePath = paths.get(table.cacheId);
        if (!cache || !cachePath) continue;
        const path = ctx.pkg.freePath('xl/pivotTables/pivotTable', '.xml');
        const render = renderOf(cache, table, system);
        ctx.pkg.addPart(
          path,
          CT_PIVOT_TABLE,
          tableDefinitionXml(cache, table, render, system, numFmtId),
        );
        ctx.pkg.addRel(path, REL_CACHE_DEFINITION, cachePath);
        ctx.pkg.addRel(sheetPath, REL_PIVOT_TABLE, path);
      }
    });
    written.delete(ctx.workbook);
  },
  readPackage: readTables,
};
