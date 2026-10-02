/** Excel's error values, spelled as a cell shows them. */
export const ERROR_CODES = [
  '#NULL!',
  '#DIV/0!',
  '#VALUE!',
  '#REF!',
  '#NAME?',
  '#NUM!',
  '#N/A',
  '#GETTING_DATA',
  '#SPILL!',
  '#CALC!',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** An error a cell holds or a formula returns, as #DIV/0!. */
export interface CellError {
  readonly error: ErrorCode;
}

/**
 * What a cell holds once calculated: a number (dates and times included, as
 * serial numbers), text, a logical, an error, or null for an empty cell.
 */
export type CellValue = number | string | boolean | CellError | null;

// One frozen object per code, so errors compare with ===.
const interned = Object.fromEntries(
  ERROR_CODES.map((code) => [code, Object.freeze({ error: code })]),
) as Record<ErrorCode, CellError>;

/** The error value for `code`. */
export function cellError(code: ErrorCode): CellError {
  return interned[code];
}

export function isCellError(value: unknown): value is CellError {
  return typeof value === 'object' && value !== null && 'error' in value;
}

/** The error `text` spells, as typed or read from a file, ignoring case. */
export function parseError(text: string): CellError | undefined {
  const code = ERROR_CODES.find((candidate) => candidate === text.toUpperCase());
  return code && cellError(code);
}
