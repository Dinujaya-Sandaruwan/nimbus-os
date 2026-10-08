import { useSyncExternalStore } from 'react';

import { openUrl } from '@/system/open';

import {
  allFunctionInfo,
  argName,
  functionInfo,
  MORE_ARGS,
  type FunctionInfo,
} from '../../shared/engine/functionInfo';

/**
 * The lists Insert Function and the Function Library show: the functions
 * used last, and the ones a search finds.
 */

/** What Excel's Most Recently Used starts with, before any are used. */
const FIRST_RECENT = [
  'SUM',
  'AVERAGE',
  'IF',
  'HYPERLINK',
  'COUNT',
  'MAX',
  'SIN',
  'SUMIF',
  'PMT',
  'STDEV',
];
const RECENT_COUNT = 10;
const KEY = 'nimbus.sheets.recentFunctions';

let recent: string[] = load();
const listeners = new Set<() => void>();

function load(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (Array.isArray(saved) && saved.every((name) => typeof name === 'string'))
      return saved.slice(0, RECENT_COUNT);
  } catch {
    // Storage blocked or unreadable: start from Excel's list.
  }
  return FIRST_RECENT;
}

/** The functions inserted last, most recent first, as Excel keeps ten. */
export function recentFunctions(): readonly string[] {
  return recent;
}

/** Puts a function at the top of Most Recently Used, as inserting it through the dialogs does. */
export function noteFunctionUsed(name: string): void {
  const key = name.toUpperCase();
  recent = [key, ...recent.filter((other) => other !== key)].slice(0, RECENT_COUNT);
  try {
    localStorage.setItem(KEY, JSON.stringify(recent));
  } catch {
    // The list just isn't kept for next time.
  }
  for (const listener of listeners) listener();
}

/** Most Recently Used, re-rendering when it changes. */
export function useRecentFunctions(): readonly string[] {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, recentFunctions);
}

/**
 * Insert Function's search: the functions whose name or description has
 * the words typed, best first: a name typed in full, then names that
 * start with a word, then by how many words the description has.
 */
export function searchFunctions(query: string): string[] {
  const words = query
    .toLowerCase()
    .split(/[^a-z0-9.]+/)
    .filter((word) => word.length > 1 || /\d/.test(word));
  if (words.length === 0) return [];
  const exact = functionInfo(query.trim());
  const scored: { name: string; score: number }[] = [];
  for (const info of allFunctionInfo()) {
    const name = info.name.toLowerCase();
    const text = info.description.toLowerCase();
    let score = 0;
    for (const word of words) {
      if (name === word) score += 100;
      else if (name.startsWith(word)) score += 10;
      if (new RegExp(`\\b${word.replace(/\./g, '\\.')}`).test(text)) score += 3;
    }
    if (score > 0) scored.push({ name: info.name, score });
  }
  scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const names = scored.map((entry) => entry.name);
  return exact ? [exact.name, ...names.filter((name) => name !== exact.name)] : names;
}

/** The line Insert Function writes a function's syntax in: `SUM(number1,number2,...)`. */
export function syntaxOf(info: FunctionInfo): string {
  const args = info.args.map((arg) => (arg === MORE_ARGS ? arg : argName(arg)));
  return `${info.name}(${args.join(',')})`;
}

/** Opens Microsoft's help on function `name` in the Web app, as Help on this function does. */
export function openFunctionHelp(name: string): void {
  const query = encodeURIComponent(`${name} function`);
  openUrl(`https://support.microsoft.com/search/results?query=${query}`);
}
