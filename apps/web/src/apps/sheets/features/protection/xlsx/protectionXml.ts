import {
  DEFAULT_PERMISSIONS,
  type PasswordHash,
  type ProtectedRange,
  type SheetPermissions,
} from '../../../shared/model/protection';
import { formatSqref, parseSqref } from '../../../shared/model/rangeList';
import type {
  SheetReadContext,
  SheetWriteContext,
  WorkbookReadContext,
  WorkbookWriteContext,
  XlsxExtension,
} from '../../../shared/ooxml/extension';
import { attr, boolAttr, el, kids, numAttr, type AttrValue } from '../../../shared/ooxml/xml';

/**
 * Protection in `.xlsx`: `<sheetProtection>` and `<protectedRanges>` in
 * each worksheet, `<workbookProtection>` in the workbook. Passwords are
 * hashes either way: `algorithmName`, `hashValue`, `saltValue` and
 * `spinCount` (Excel 2013 on), or the old 16-bit hash in `password`.
 */

/**
 * Each permission's attribute and its schema default. The attributes say
 * what's protected, so `1` means the action is not allowed.
 */
const PERMISSION_DEFAULTS: Record<keyof SheetPermissions, boolean> = {
  objects: false,
  scenarios: false,
  formatCells: true,
  formatColumns: true,
  formatRows: true,
  insertColumns: true,
  insertRows: true,
  insertHyperlinks: true,
  deleteColumns: true,
  deleteRows: true,
  selectLockedCells: false,
  sort: true,
  autoFilter: true,
  pivotTables: true,
  selectUnlockedCells: false,
};

const PERMISSIONS = Object.keys(PERMISSION_DEFAULTS) as (keyof SheetPermissions)[];

/** `hashValue` as the workbook names it, `workbookHashValue`. */
const prefixed = (prefix: string, base: string) =>
  prefix ? prefix + base.charAt(0).toUpperCase() + base.slice(1) : base;

/** A hash from attributes named with `prefix` (`workbook` for the workbook's), or the legacy one. */
function readHash(node: Element, prefix: string, legacy: string): PasswordHash | undefined {
  const name = (base: string) => prefixed(prefix, base);
  const algorithm = attr(node, name('algorithmName'));
  const hash = attr(node, name('hashValue'));
  const salt = attr(node, name('saltValue'));
  if (algorithm && hash && salt)
    return { algorithm, hash, salt, spinCount: numAttr(node, name('spinCount')) ?? 0 };
  const old = attr(node, legacy);
  return old ? { legacy: old } : undefined;
}

function hashAttrs(
  hash: PasswordHash | undefined,
  prefix: string,
  legacy: string,
): Record<string, AttrValue> {
  if (!hash) return {};
  if ('legacy' in hash) return { [legacy]: hash.legacy };
  const name = (base: string) => prefixed(prefix, base);
  return {
    [name('algorithmName')]: hash.algorithm,
    [name('hashValue')]: hash.hash,
    [name('saltValue')]: hash.salt,
    [name('spinCount')]: hash.spinCount,
  };
}

export function readSheetProtection([node]: Element[], ctx: SheetReadContext): void {
  if (!node || !boolAttr(node, 'sheet', false)) return;
  const allow = { ...DEFAULT_PERMISSIONS };
  for (const key of PERMISSIONS) allow[key] = !boolAttr(node, key, PERMISSION_DEFAULTS[key]);
  const password = readHash(node, '', 'password');
  ctx.sheet.protection = password ? { password, allow } : { allow };
}

export function writeSheetProtection(ctx: SheetWriteContext): string | undefined {
  const protection = ctx.sheet.protection;
  if (!protection) return undefined;
  const attrs: Record<string, AttrValue> = {
    ...hashAttrs(protection.password, '', 'password'),
    sheet: true,
  };
  for (const key of PERMISSIONS) {
    const locked = !protection.allow[key];
    if (locked !== PERMISSION_DEFAULTS[key]) attrs[key] = locked;
  }
  return el('sheetProtection', attrs);
}

export function readProtectedRanges([node]: Element[], ctx: SheetReadContext): void {
  const ranges: ProtectedRange[] = [];
  for (const each of kids(node, 'protectedRange')) {
    const parts = parseSqref(attr(each, 'sqref'));
    if (!parts.length) continue;
    const password = readHash(each, '', 'password');
    const name = attr(each, 'name') ?? `Range${String(ranges.length + 1)}`;
    ranges.push(password ? { name, ranges: parts, password } : { name, ranges: parts });
  }
  if (ranges.length) ctx.sheet.protectedRanges = ranges;
}

export function writeProtectedRanges(ctx: SheetWriteContext): string | undefined {
  const ranges = ctx.sheet.protectedRanges;
  if (!ranges?.length) return undefined;
  return el(
    'protectedRanges',
    {},
    ...ranges.map((range) =>
      el('protectedRange', {
        ...hashAttrs(range.password, '', 'password'),
        sqref: formatSqref(range.ranges),
        name: range.name,
      }),
    ),
  );
}

export function readWorkbookProtection([node]: Element[], ctx: WorkbookReadContext): void {
  if (!node) return;
  const structure = boolAttr(node, 'lockStructure', false);
  const windows = boolAttr(node, 'lockWindows', false);
  if (!structure && !windows) return;
  const password = readHash(node, 'workbook', 'workbookPassword');
  ctx.workbook.protection = password ? { structure, windows, password } : { structure, windows };
}

export function writeWorkbookProtection(ctx: WorkbookWriteContext): string | undefined {
  const protection = ctx.workbook.protection;
  if (!protection || (!protection.structure && !protection.windows)) return undefined;
  return el('workbookProtection', {
    ...hashAttrs(protection.password, 'workbook', 'workbookPassword'),
    lockStructure: protection.structure || undefined,
    lockWindows: protection.windows || undefined,
  });
}

export const protectionXlsx: XlsxExtension = {
  name: 'protection',
  worksheet: {
    sheetProtection: { read: readSheetProtection, write: writeSheetProtection },
    protectedRanges: { read: readProtectedRanges, write: writeProtectedRanges },
  },
  workbook: {
    workbookProtection: { read: readWorkbookProtection, write: writeWorkbookProtection },
  },
};
