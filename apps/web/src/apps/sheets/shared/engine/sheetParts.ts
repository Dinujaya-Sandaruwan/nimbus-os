import type { RangeRef } from '../model/address';
import type { AnchorPoint, DrawingAnchor } from '../model/anchor';
import type { Chart, ChartData, ChartText } from '../model/charts';
import type { AutoFilter } from '../model/filter';
import type { CfRule } from '../model/conditionalFormat';
import type { Sheet } from '../model/sheet';
import type { SortState } from '../model/sort';
import type { DataValidation } from '../model/validation';
import type { Workbook } from '../model/workbook';

import { adjustFormulaText, shiftRange, type ShiftEdit, type StructuralEdit } from './adjust';

/**
 * What a sheet keeps beside its cells that points at them: conditional
 * formats, validation rules, filters, the last sort, charts (their place
 * and the cells they read), PivotTables and their sources. Inserting or
 * deleting rows and columns, cutting cells and renaming sheets carry these
 * along as they do the formulas in cells. Tables and page setup do their
 * own (see Shifter), for the edits they may refuse or have to write cells.
 */

type Text = (formula: string) => string;

/** A row or column's index after an edit; deleted ones land where the deletion was. */
function shiftLine(line: number, edit: ShiftEdit): number {
  if (edit.type === 'insert') return line >= edit.at ? line + edit.count : line;
  if (line < edit.at) return line;
  return line >= edit.at + edit.count ? line - edit.count : edit.at;
}

function shiftPoint(point: AnchorPoint, edit: ShiftEdit): AnchorPoint {
  const rows = edit.axis === 'rows';
  const line = rows ? point.row : point.col;
  const moved = shiftLine(line, edit);
  if (moved === line) return point;
  const gone = edit.type === 'delete' && line < edit.at + edit.count;
  return rows
    ? { ...point, row: moved, rowOffset: gone ? 0 : point.rowOffset }
    : { ...point, col: moved, colOffset: gone ? 0 : point.colOffset };
}

/**
 * Where an object goes when whole lines come and go. As Format > Properties
 * says: `twoCell` moves and stretches with the cells under it, `oneCell`
 * moves with its top-left cell and keeps its size, `absolute` stays.
 */
export function shiftAnchor(anchor: DrawingAnchor, edit: ShiftEdit): DrawingAnchor {
  if (edit.span || anchor.editAs === 'absolute') return anchor;
  const from = shiftPoint(anchor.from, edit);
  if (anchor.editAs === 'oneCell') {
    const rows = edit.axis === 'rows';
    const moved = rows ? from.row - anchor.from.row : from.col - anchor.from.col;
    if (moved === 0) return anchor;
    const to = rows
      ? { ...anchor.to, row: anchor.to.row + moved }
      : { ...anchor.to, col: anchor.to.col + moved };
    return { ...anchor, from, to };
  }
  const to = shiftPoint(anchor.to, edit);
  return from === anchor.from && to === anchor.to ? anchor : { ...anchor, from, to };
}

function shiftRanges(ranges: readonly RangeRef[], edit: ShiftEdit | undefined): RangeRef[] {
  if (!edit) return [...ranges];
  return ranges.flatMap((range) => shiftRange(range, edit) ?? []);
}

function adjustRule(rule: CfRule, text: Text, edit: ShiftEdit | undefined): CfRule | undefined {
  const ranges = shiftRanges(rule.ranges, edit);
  if (ranges.length === 0) return undefined;
  if (rule.type === 'cellIs')
    return {
      ...rule,
      ranges,
      formula1: text(rule.formula1),
      ...(rule.formula2 !== undefined && { formula2: text(rule.formula2) }),
    };
  if (rule.type === 'expression') return { ...rule, ranges, formula: text(rule.formula) };
  return { ...rule, ranges };
}

function adjustValidation(
  rule: DataValidation,
  text: Text,
  edit: ShiftEdit | undefined,
): DataValidation | undefined {
  const ranges = shiftRanges(rule.ranges, edit);
  if (ranges.length === 0) return undefined;
  return {
    ...rule,
    ranges,
    formula1: text(rule.formula1),
    ...(rule.formula2 !== undefined && { formula2: text(rule.formula2) }),
  };
}

function shiftSort(sort: SortState, edit: ShiftEdit): SortState | undefined {
  const range = shiftRange(sort.range, edit);
  if (!range) return undefined;
  const conditions = sort.conditions.flatMap((condition) => {
    const ref = shiftRange(condition.ref, edit);
    return ref ? [{ ...condition, ref }] : [];
  });
  return conditions.length > 0 ? { ...sort, range, conditions } : undefined;
}

function shiftFilter(filter: AutoFilter, edit: ShiftEdit): AutoFilter | undefined {
  const range = shiftRange(filter.range, edit);
  if (!range) return undefined;
  const columns =
    edit.axis === 'rows'
      ? filter.columns
      : filter.columns.flatMap((column) => {
          const place = filter.range.left + column.col;
          if (edit.type === 'delete' && place >= edit.at && place < edit.at + edit.count) return [];
          return [{ ...column, col: shiftLine(place, edit) - range.left }];
        });
  const sort = filter.sort && shiftSort(filter.sort, edit);
  return { ...filter, range, columns, sort };
}

const chartData = <T extends ChartData | ChartText>(data: T, text: Text): T =>
  data.ref === undefined ? data : { ...data, ref: text(data.ref) };

function adjustChart(chart: Chart, text: Text, edit: ShiftEdit | undefined): Chart {
  return {
    ...chart,
    anchor: edit ? shiftAnchor(chart.anchor, edit) : chart.anchor,
    series: chart.series.map((series) => ({
      ...series,
      ...(series.name && { name: chartData(series.name, text) }),
      ...(series.categories && { categories: chartData(series.categories, text) }),
      values: chartData(series.values, text),
      ...(series.bubbleSizes && { bubbleSizes: chartData(series.bubbleSizes, text) }),
    })),
    ...(chart.title && { title: chartData(chart.title, text) }),
  };
}

function adjustSheet(sheet: Sheet, text: Text, edit: ShiftEdit | undefined): void {
  if (sheet.conditionalFormats)
    sheet.conditionalFormats = sheet.conditionalFormats.flatMap(
      (rule) => adjustRule(rule, text, edit) ?? [],
    );
  if (sheet.validations)
    sheet.validations = sheet.validations.flatMap(
      (rule) => adjustValidation(rule, text, edit) ?? [],
    );
  if (sheet.charts) sheet.charts = sheet.charts.map((chart) => adjustChart(chart, text, edit));
  if (!edit) return;
  if (sheet.pictures)
    sheet.pictures = sheet.pictures.map((picture) => ({
      ...picture,
      anchor: shiftAnchor(picture.anchor, edit),
    }));
  if (sheet.autoFilter) sheet.autoFilter = shiftFilter(sheet.autoFilter, edit);
  if (sheet.sortState) sheet.sortState = shiftSort(sheet.sortState, edit);
  if (sheet.pivotTables && !edit.span)
    sheet.pivotTables = sheet.pivotTables.map((table) => {
      const { row, col } = table.location;
      return {
        ...table,
        location:
          edit.axis === 'rows'
            ? { row: shiftLine(row, edit), col }
            : { row, col: shiftLine(col, edit) },
      };
    });
}

/** Rewrites what `workbook`'s sheets keep beside their cells for `edit`, before it happens. */
export function adjustSheetParts(
  workbook: Workbook,
  edit: StructuralEdit,
  sheetIdOf: (name: string) => number | undefined,
): void {
  for (const sheet of workbook.sheets) {
    const text: Text = (formula) =>
      adjustFormulaText(formula, { sheetId: sheet.id, sheetIdOf }, edit);
    const shifting = edit.type !== 'sheet' && edit.type !== 'move' && edit.sheetId === sheet.id;
    adjustSheet(sheet, text, shifting ? edit : undefined);
  }
  // A new list, not changes in place: undo's copies of the workbook share this one.
  if (workbook.pivotCaches)
    workbook.pivotCaches = workbook.pivotCaches.map((cache) => {
      const { source } = cache;
      if (source.type !== 'range') return cache;
      if (edit.type === 'sheet')
        return edit.from === source.sheet && edit.to !== undefined
          ? { ...cache, source: { ...source, sheet: edit.to } }
          : cache;
      if (edit.type === 'move' || sheetIdOf(source.sheet) !== edit.sheetId) return cache;
      const range = shiftRange(source.range, edit);
      return range ? { ...cache, source: { ...source, range } } : cache;
    });
}
