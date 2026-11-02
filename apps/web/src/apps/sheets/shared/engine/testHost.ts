import { parseA1 } from '../model/address';
import type { CellValue } from '../model/values';

import type { Node } from './ast';
import { ArrayValue, type Area, type Scalar } from './calcValues';
import { Evaluator, type EvalHost } from './evaluator';
import type { CellLook, PivotDataRequest, RowHidden } from './functions/registry';
import { parseFormula } from './parser';
import { pickTable, type TableInfo } from './structured';

/**
 * For tests: a workbook of three sheets as a plain map, so formulas can be
 * evaluated without the engine.
 */
export class TestHost implements EvalHost {
  date1904 = false;
  readonly cells = new Map<string, Scalar>();
  readonly sheets = ['Sheet1', 'Sheet2', 'Sheet3'];
  readonly names = new Map<string, string>();
  readonly spills = new Map<string, Area>();
  /** Formulas behind cells (with or without `=`), keyed as `cells` is; their values still go in `cells`. */
  readonly formulas = new Map<string, string>();
  /** Hidden rows, keyed `sheetId:row`. */
  readonly hiddenRows = new Map<string, Exclude<RowHidden, undefined>>();

  /** Tables, for structured references. */
  readonly tables: TableInfo[] = [];

  table(name: string | undefined, sheetId: number, row: number, col: number) {
    return pickTable(this.tables, name, sheetId, row, col);
  }

  /** GETPIVOTDATA's answers; left unset, every call is #REF!. */
  pivot: ((request: PivotDataRequest) => Scalar | undefined) | undefined;

  pivotData(request: PivotDataRequest): Scalar | undefined {
    return this.pivot?.(request);
  }

  /** How cells look, by `sheetId:row:col`, for CELL. */
  readonly looks = new Map<string, Partial<CellLook>>();

  formula(sheetId: number, row: number, col: number): string | undefined {
    return this.formulas.get(`${sheetId}:${row}:${col}`)?.replace(/^=/, '');
  }

  sheetIds(): readonly number[] {
    return this.sheets.map((_, i) => i + 1);
  }

  sheetName(sheetId: number): string | undefined {
    return this.sheets[sheetId - 1];
  }

  cellLook(sheetId: number, row: number, col: number): CellLook {
    const look = this.looks.get(`${sheetId}:${row}:${col}`);
    return {
      numFmt: 'General',
      hAlign: 'general',
      locked: true,
      width: 8.43,
      defaultWidth: true,
      ...look,
    };
  }

  set(a1: string, value: CellValue, sheetId = 1): void {
    const ref = parseA1(a1);
    if (!ref) throw new Error(a1);
    this.cells.set(`${sheetId}:${ref.top}:${ref.left}`, value);
  }

  /** Puts a formula (without `=`) and the value it gave in a cell. */
  setFormula(a1: string, formula: string, value: CellValue, sheetId = 1): void {
    this.set(a1, value, sheetId);
    const ref = parseA1(a1);
    if (ref) this.formulas.set(`${sheetId}:${ref.top}:${ref.left}`, formula);
  }

  sheetId(name: string): number | undefined {
    const index = this.sheets.findIndex((sheet) => sheet.toUpperCase() === name.toUpperCase());
    return index < 0 ? undefined : index + 1;
  }

  sheetSpan(first: string, last: string): number[] | undefined {
    const a = this.sheetId(first);
    const b = this.sheetId(last);
    if (a === undefined || b === undefined) return undefined;
    const ids: number[] = [];
    for (let id = Math.min(a, b); id <= Math.max(a, b); id++) ids.push(id);
    return ids;
  }

  cellValue(sheetId: number, row: number, col: number): Scalar {
    return this.cells.get(`${sheetId}:${row}:${col}`) ?? null;
  }

  forEachValue(
    area: Area,
    visit: (value: Exclude<Scalar, null>, row: number, col: number) => unknown,
  ): void {
    for (const [key, value] of this.cells) {
      const [sheetId = 0, row = 0, col = 0] = key.split(':').map(Number);
      if (
        value !== null &&
        sheetId === area.sheetId &&
        row >= area.top &&
        row <= area.bottom &&
        col >= area.left &&
        col <= area.right
      )
        visit(value, row, col);
    }
  }

  cellFormula(sheetId: number, row: number, col: number): Node | undefined {
    const formula = this.formulas.get(`${sheetId}:${row}:${col}`);
    const parsed = formula === undefined ? undefined : parseFormula(formula);
    return parsed?.ok ? parsed.ast : undefined;
  }

  rowHidden(sheetId: number, row: number): RowHidden {
    return this.hiddenRows.get(`${sheetId}:${row}`);
  }

  spillArea(sheetId: number, row: number, col: number): Area | undefined {
    return this.spills.get(`${sheetId}:${row}:${col}`);
  }

  definedName(name: string): Node | undefined {
    const formula = this.names.get(name.toUpperCase());
    const parsed = formula === undefined ? undefined : parseFormula(formula);
    return parsed?.ok ? parsed.ast : undefined;
  }

  now(): number {
    return 0;
  }

  random(): number {
    return 0.5;
  }
}

/** For tests: a TestHost and helpers that evaluate a formula in a cell of Sheet1. */
export function setupEvaluator() {
  const host = new TestHost();
  const evaluator = new Evaluator(host);
  const calc = (formula: string, at = 'A1'): Scalar | ArrayValue => {
    const parsed = parseFormula(formula);
    if (!parsed.ok) throw new Error(parsed.error.message);
    const cell = parseA1(at);
    return evaluator.evaluateFormula(parsed.ast, 1, cell?.top ?? 0, cell?.left ?? 0);
  };
  const rows = (formula: string) => {
    const result = calc(formula);
    if (!(result instanceof ArrayValue)) throw new Error(`${formula} did not give an array`);
    return Array.from({ length: result.rows }, (_, r) =>
      Array.from({ length: result.cols }, (_, c) => result.get(r, c)),
    );
  };
  return { host, calc, rows };
}
