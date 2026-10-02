import { createSheet, type Sheet } from '../model/sheet';
import type { Workbook } from '../model/workbook';

import {
  checkExtensions,
  inSchemaOrder,
  WORKBOOK_ORDER,
  WORKSHEET_ORDER,
  type SheetReadContext,
  type SheetWriteContext,
  type WorkbookReadContext,
  type WorkbookWriteContext,
  type XlsxExtension,
} from './extension';
import type { PackageReader, PackageWriter, Rel } from './package';
import { attr, el, join, kid, kids, NS, parseXml, type Markup } from './xml';

/**
 * Runs extensions' hooks against an in-memory package, for feature tests
 * that can't reach features/xlsx: what the hooks write is kept as parts,
 * worksheet and workbook XML in schema order, and read back as `readXlsx`
 * would hand it to them.
 */

export interface HookedFile {
  /** Parts the hooks added, by path. */
  parts: Map<string, { contentType: string; data: string | Uint8Array }>;
  /** Relationships by the part they're from. */
  rels: Map<string, Rel[]>;
  /** The `<dxf>`s the hooks added, by index. */
  dxfs: string[];
  /** Each sheet's worksheet part, holding only what the hooks wrote. */
  sheets: string[];
  workbook: string;
}

const sheetPath = (index: number) => `xl/worksheets/sheet${String(index + 1)}.xml`;
const WORKBOOK_PATH = 'xl/workbook.xml';

const isEmpty = (markup: Markup) => join([markup]) === '';

/** Writes what `extensions` write for `workbook`. */
export function writeHooks(workbook: Workbook, extensions: readonly XlsxExtension[]): HookedFile {
  checkExtensions(extensions);
  const file: HookedFile = {
    parts: new Map(),
    rels: new Map(),
    dxfs: [],
    sheets: [],
    workbook: '',
  };
  const addRel = (from: string, type: string, target: string, external = false) => {
    const list = file.rels.get(from) ?? [];
    const id = `rId${String(list.length + 1)}`;
    list.push({ id, type, target, external });
    file.rels.set(from, list);
    return id;
  };
  const pkg: PackageWriter = {
    addPart: (path, contentType, data) => file.parts.set(path, { contentType, data }),
    addDefault: () => undefined,
    freePath: (prefix, suffix) => {
      for (let n = 1; ; n++)
        if (!file.parts.has(`${prefix}${n}${suffix}`)) return `${prefix}${n}${suffix}`;
    },
    addRel,
  };
  const base: WorkbookWriteContext = {
    workbook,
    pkg,
    path: WORKBOOK_PATH,
    addDxf: (markup) => file.dxfs.push(markup) - 1,
    xfOf: (styleId) => styleId ?? 0,
    addRel: (type, target, external) => addRel(WORKBOOK_PATH, type, target, external),
  };
  workbook.sheets.forEach((sheet, index) => {
    const path = sheetPath(index);
    const ctx: SheetWriteContext = {
      ...base,
      path,
      sheet,
      index,
      addRel: (type, target, external) => addRel(path, type, target, external),
    };
    const elements = new Map<string, Markup>();
    const exts: Markup[] = [];
    for (const extension of extensions) {
      for (const [name, hook] of Object.entries(extension.worksheet ?? {})) {
        const markup = hook.write?.(ctx);
        if (!isEmpty(markup)) elements.set(name, markup);
      }
      for (const hook of Object.values(extension.worksheetExt ?? {})) {
        const markup = hook.write?.(ctx);
        if (!isEmpty(markup)) exts.push(markup);
      }
    }
    if (exts.length) elements.set('extLst', el('extLst', {}, exts));
    file.sheets.push(
      el(
        'worksheet',
        { xmlns: NS.main, 'xmlns:r': NS.r },
        inSchemaOrder(WORKSHEET_ORDER, elements),
      ),
    );
  });
  const elements = new Map<string, Markup>();
  for (const extension of extensions)
    for (const [name, hook] of Object.entries(extension.workbook ?? {})) {
      const markup = hook.write?.(base);
      if (!isEmpty(markup)) elements.set(name, markup);
    }
  for (const extension of extensions) extension.writePackage?.(base);
  file.workbook = el(
    'workbook',
    { xmlns: NS.main, 'xmlns:r': NS.r },
    inSchemaOrder(WORKBOOK_ORDER, elements),
  );
  return file;
}

function reader(file: HookedFile): PackageReader {
  const text = (path: string) => {
    const index = file.sheets.findIndex((_, i) => sheetPath(i) === path);
    if (index >= 0) return file.sheets[index];
    if (path === WORKBOOK_PATH) return file.workbook;
    const data = file.parts.get(path)?.data;
    return typeof data === 'string' ? data : undefined;
  };
  return {
    xml: (path) => {
      const source = text(path);
      return source === undefined ? null : parseXml(source);
    },
    bytes: (path) => {
      const data = file.parts.get(path)?.data;
      return data === undefined || typeof data === 'string' ? undefined : data;
    },
    rels: (path) => new Map((file.rels.get(path) ?? []).map((rel) => [rel.id, rel])),
    paths: () => [...file.sheets.map((_, i) => sheetPath(i)), WORKBOOK_PATH, ...file.parts.keys()],
  };
}

/** Reads `file` into `workbook` (whose sheets line up with the file's) through `extensions`. */
export function readHooks(
  file: HookedFile,
  workbook: Workbook,
  extensions: readonly XlsxExtension[],
): void {
  const pkg = reader(file);
  const dxfs = file.dxfs.map((markup) => {
    const doc = parseXml(markup);
    if (!doc) throw new Error(`Not a dxf: ${markup}`);
    return doc.documentElement;
  });
  const base: WorkbookReadContext = {
    workbook,
    pkg,
    path: WORKBOOK_PATH,
    rels: pkg.rels(WORKBOOK_PATH),
    dxfs,
    sheetAt: (index) => workbook.sheets[index],
  };
  workbook.sheets.forEach((sheet, index) => {
    const path = sheetPath(index);
    const root = pkg.xml(path)?.documentElement;
    const ctx: SheetReadContext = { ...base, path, rels: pkg.rels(path), sheet };
    const exts = kids(kid(root, 'extLst'), 'ext');
    for (const extension of extensions) {
      for (const [name, hook] of Object.entries(extension.worksheet ?? {})) {
        const elements = kids(root, name);
        if (hook.read && elements.length) hook.read(elements, ctx);
      }
      for (const [uri, hook] of Object.entries(extension.worksheetExt ?? {})) {
        const elements = exts.filter(
          (ext) => attr(ext, 'uri')?.toLowerCase() === uri.toLowerCase(),
        );
        if (hook.read && elements.length) hook.read(elements, ctx);
      }
    }
  });
  const root = pkg.xml(WORKBOOK_PATH)?.documentElement;
  for (const extension of extensions)
    for (const [name, hook] of Object.entries(extension.workbook ?? {})) {
      const elements = kids(root, name);
      if (hook.read && elements.length) hook.read(elements, base);
    }
  for (const extension of extensions) extension.readPackage?.(base);
}

/** A sheet with `sheet`'s id, name and cells and nothing else, as the core reads it. */
function bareSheet(sheet: Sheet): Sheet {
  const copy = createSheet(sheet.id, sheet.name);
  for (const [row, cells] of sheet.cells) copy.cells.set(row, new Map(cells));
  return copy;
}

/**
 * Writes `workbook` through `extensions` and reads the file back into a
 * copy holding only what the core would read (sheets, cells, names,
 * styles), which it returns with the file.
 */
export function roundTrip(
  workbook: Workbook,
  extensions: readonly XlsxExtension[],
): { workbook: Workbook; file: HookedFile } {
  const file = writeHooks(workbook, extensions);
  const copy: Workbook = {
    ...workbook,
    sheets: workbook.sheets.map(bareSheet),
    names: workbook.names.map((name) => ({ ...name })),
  };
  readHooks(file, copy, extensions);
  return { workbook: copy, file };
}
