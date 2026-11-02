import { dateToSerial } from '../../shared/format/dates';
import type { CellDecorator, CellLook } from '../../shared/grid/contracts';
import type { Sheet } from '../../shared/model/sheet';
import type { SheetsStore } from '../../shared/store/store';

import { CfIconGlyph } from './components/CfIconGlyph';
import { resolveColor } from './logic/colors';
import { createCfEvaluator, type CfLook, type CfLookup } from './logic/evaluate';

/** Today as a serial date in the workbook's date system. */
function todaySerial(date1904: boolean): number {
  const now = new Date();
  return (
    dateToSerial(now.getFullYear(), now.getMonth() + 1, now.getDate(), date1904 ? 1904 : 1900) ?? 0
  );
}

/** A rule's look in the grid's terms, its colours resolved against the theme. */
export function cellLookOf(look: CfLook, theme?: Parameters<typeof resolveColor>[1]): CellLook {
  const out: CellLook = {};
  const format = look.format;
  if (format) {
    if (format.fill) out.fill = resolveColor(format.fill.color, theme);
    if (format.fontColor !== undefined) out.color = resolveColor(format.fontColor, theme);
    if (format.bold !== undefined) out.bold = format.bold;
    if (format.italic !== undefined) out.italic = format.italic;
    if (format.underline !== undefined) out.underline = format.underline !== 'none';
    if (format.strike !== undefined) out.strike = format.strike;
    if (format.numFmt !== undefined) out.numFmt = format.numFmt;
    const borders: CellLook['borders'] = {};
    if (format.borderTop) borders.top = format.borderTop;
    if (format.borderBottom) borders.bottom = format.borderBottom;
    if (format.borderLeft) borders.left = format.borderLeft;
    if (format.borderRight) borders.right = format.borderRight;
    if (Object.keys(borders).length) out.borders = borders;
  }
  if (look.bar) {
    const { start, end, color, gradient, border } = look.bar;
    out.bar = { start, end, color, gradient, ...(border ? { border } : {}) };
  }
  if (look.icon) out.icon = <CfIconGlyph icon={look.icon} size={14} />;
  if (look.hideValue) out.hideValue = true;
  return out;
}

/**
 * Draws conditional formats in the grid. The decorator stays the same
 * object, so rows needn't redraw for it; each sheet's rules are worked out
 * afresh once per change to the workbook, and rows under a rule redraw on
 * every change, since a rule may compare a cell with others.
 */
export function cfDecorator(store: SheetsStore): CellDecorator {
  const cache = new WeakMap<Sheet, { revision: number; lookup: CfLookup }>();
  const lookupFor = (sheet: Sheet): CfLookup => {
    const { engine, revision } = store.getState();
    const cached = cache.get(sheet);
    if (cached?.revision === revision) return cached.lookup;
    const workbook = engine.workbook;
    const lookup = createCfEvaluator(sheet, {
      evaluate: (formula, at, base) => engine.evaluate(sheet.id, formula, at, base),
      today: todaySerial(workbook.date1904),
      dateSystem: workbook.date1904 ? 1904 : 1900,
      theme: workbook.theme.colors,
    });
    cache.set(sheet, { revision, lookup });
    return lookup;
  };
  return {
    look: ({ sheet, row, col }) => {
      if (!sheet.conditionalFormats?.length) return null;
      const look = lookupFor(sheet)(row, col);
      return look ? cellLookOf(look, store.getState().engine.workbook.theme.colors) : null;
    },
    volatile: (sheet, row) =>
      sheet.conditionalFormats?.some((rule) =>
        rule.ranges.some((range) => row >= range.top && row <= range.bottom),
      ) ?? false,
  };
}
