/**
 * The categories Insert Function sorts functions into, in the order its
 * category list shows them after Most Recently Used and All.
 */
export const FUNCTION_CATEGORIES = [
  'Financial',
  'Date & Time',
  'Math & Trig',
  'Statistical',
  'Lookup & Reference',
  'Database',
  'Text',
  'Logical',
  'Information',
  'Engineering',
  'Cube',
  'Compatibility',
  'Web',
] as const;

export type FunctionCategory = (typeof FUNCTION_CATEGORIES)[number];

/**
 * One function's help, written compactly: its arguments as the ScreenTip
 * shows them, joined by `, ` (`[optional]`, `...` where more may follow),
 * the one-line description, then a line for each argument in turn. An
 * argument without a line of its own shares the last one, as `number2`
 * shares `number1`'s.
 */
export type InfoEntry = readonly [args: string, description: string, ...argHelp: string[]];

/** A category's functions, keyed by name. */
export type InfoTable = Readonly<Record<string, InfoEntry>>;
