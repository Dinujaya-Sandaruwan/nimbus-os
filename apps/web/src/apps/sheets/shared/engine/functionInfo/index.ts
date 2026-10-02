import { COMPATIBILITY_INFO } from './compatibilityInfo';
import { DATABASE_INFO } from './databaseInfo';
import { DATE_TIME_INFO } from './dateTimeInfo';
import { DISTRIBUTION_INFO } from './distributionInfo';
import { ENGINEERING_INFO } from './engineeringInfo';
import { FINANCIAL_INFO } from './financialInfo';
import { INFORMATION_INFO } from './informationInfo';
import type { FunctionCategory, InfoTable } from './infoTypes';
import { LOGICAL_INFO } from './logicalInfo';
import { LOOKUP_INFO } from './lookupInfo';
import { MATH_INFO } from './mathInfo';
import { STATISTICAL_INFO } from './statisticalInfo';
import { TEXT_INFO } from './textInfo';
import { WEB_INFO } from './webInfo';

export { FUNCTION_CATEGORIES } from './infoTypes';
export type { FunctionCategory } from './infoTypes';

/**
 * What Insert Function, Function Arguments and the formula tips know of
 * a function: where it's filed, what it does, and its arguments as Excel
 * names them.
 */
export interface FunctionInfo {
  name: string;
  category: FunctionCategory;
  description: string;
  /** As the ScreenTip writes them: `number1`, `[number2]`, `...`. */
  args: readonly string[];
  /** A line on each argument in `args`, leaving out `...`. */
  argHelp: readonly string[];
}

/** The `...` that stands for more arguments like the ones before it. */
export const MORE_ARGS = '...';

const TABLES: readonly [FunctionCategory, InfoTable][] = [
  ['Financial', FINANCIAL_INFO],
  ['Date & Time', DATE_TIME_INFO],
  ['Math & Trig', MATH_INFO],
  ['Statistical', STATISTICAL_INFO],
  ['Statistical', DISTRIBUTION_INFO],
  ['Lookup & Reference', LOOKUP_INFO],
  ['Database', DATABASE_INFO],
  ['Text', TEXT_INFO],
  ['Logical', LOGICAL_INFO],
  ['Information', INFORMATION_INFO],
  ['Engineering', ENGINEERING_INFO],
  ['Compatibility', COMPATIBILITY_INFO],
  ['Web', WEB_INFO],
];

let built: Map<string, FunctionInfo> | undefined;

/** Unpacks the tables on first use; most windows never open a tip. */
function infos(): Map<string, FunctionInfo> {
  if (built) return built;
  built = new Map();
  for (const [category, table] of TABLES)
    for (const [name, [syntax, description, ...help]] of Object.entries(table)) {
      const args = syntax === '' ? [] : syntax.split(', ');
      const named = args.filter((arg) => arg !== MORE_ARGS);
      const argHelp = named.map((_, i) => help[Math.min(i, help.length - 1)] ?? '');
      built.set(name, { name, category, description, args, argHelp });
    }
  return built;
}

/** Function `name`'s help, any case, or undefined when there's none. */
export function functionInfo(name: string): FunctionInfo | undefined {
  return infos().get(name.toUpperCase());
}

/** Every function with help, A to Z. */
export function allFunctionInfo(): FunctionInfo[] {
  return [...infos().values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** The names filed under `category`, A to Z. */
export function functionsIn(category: FunctionCategory): string[] {
  return allFunctionInfo()
    .filter((info) => info.category === category)
    .map((info) => info.name);
}

/** Whether the argument is optional, written `[like_this]`. */
export const isOptionalArg = (arg: string): boolean => arg.startsWith('[');

/** An argument's bare name, without brackets: `[number2]` → `number2`. */
export const argName = (arg: string): string => arg.replace(/^\[|\]$/g, '');

const trailingNumber = (arg: string | undefined): string | undefined =>
  /(\d+)$/.exec(argName(arg ?? ''))?.[1];

/**
 * The arguments that repeat for `...`: those just before it whose names
 * end in the same number (`[criteria_range2], [criteria2]` for SUMIFS).
 * Empty when the function takes a fixed list, or `...` isn't last (MAP).
 */
function repeating(args: readonly string[]): { start: number; group: string[] } {
  const more = args.indexOf(MORE_ARGS);
  if (more < 1 || more !== args.length - 1) return { start: more, group: [] };
  const number = trailingNumber(args[more - 1]);
  if (!number) return { start: more, group: [] };
  let start = more - 1;
  while (start > 0 && trailingNumber(args[start - 1]) === number) start--;
  return { start, group: args.slice(start, more) };
}

/**
 * The function's arguments with the repeating ones written out until
 * there are at least `count` named, then `...` when more may follow, as
 * Excel's tip grows `SUM(number1, [number2], [number3], ...)` while you
 * type.
 */
export function argsFor(info: FunctionInfo, count: number): string[] {
  const { group } = repeating(info.args);
  if (group.length === 0) return [...info.args];
  const named = info.args.slice(0, -1);
  for (let n = 1; named.length < count; n++)
    for (const arg of group) {
      const number = Number(trailingNumber(arg)) + n;
      named.push(`[${argName(arg).replace(/\d+$/, String(number))}]`);
    }
  return [...named, MORE_ARGS];
}

/** The help line for the `index`th argument typed, the repeating ones sharing theirs. */
export function argHelpAt(info: FunctionInfo, index: number): string {
  if (index < info.argHelp.length) return info.argHelp[index] ?? '';
  const { start, group } = repeating(info.args);
  if (group.length === 0) return '';
  return info.argHelp[start + ((index - start) % group.length)] ?? '';
}
