import type { GoToWhat } from './goTo';
import type { FindOptions } from './search';

/** The Find and Replace dialog's name in the store; its target is the tab it opens on. */
export const FIND_DIALOG = 'find-replace';

export type FindTab = 'find' | 'replace' | 'goto';

/** Word's Search: All goes round the document, Down and Up stop at its end. */
export type SearchDirection = 'all' | 'down' | 'up';

/** How many searches and replacements Find what and Replace with remember. */
const HISTORY_MAX = 20;

/** What the dialog keeps between showings, as Word's does while it runs. */
export const findMemory = {
  finds: [] as string[],
  replaces: [] as string[],
  more: false,
  direction: 'all' as SearchDirection,
  goTo: 'page' as GoToWhat,
};

/** Remembers what Go To last went to, for the next showing. */
export function rememberGoTo(what: GoToWhat): void {
  findMemory.goTo = what;
}

/** Puts text at the top of a history list, once, dropping the oldest past the limit. */
export function remember(list: string[], text: string): void {
  if (!text) return;
  const at = list.indexOf(text);
  if (at >= 0) list.splice(at, 1);
  list.unshift(text);
  list.splice(HISTORY_MAX);
}

const OPTION_NAMES: readonly (readonly [keyof FindOptions, string])[] = [
  ['matchCase', 'Match Case'],
  ['wholeWords', 'Whole Words'],
  ['wildcards', 'Use Wildcards'],
  ['prefix', 'Match Prefix'],
  ['suffix', 'Match Suffix'],
  ['ignorePunct', 'Ignore Punctuation'],
  ['ignoreSpace', 'Ignore White Space'],
];

/** The "Options:" line under Find what: every setting that isn't Word's default. */
export function optionsSummary(options: FindOptions, direction: SearchDirection): string {
  const names = OPTION_NAMES.filter(([key]) => options[key]).map(([, name]) => name);
  if (direction !== 'all') names.unshift(direction === 'down' ? 'Search Down' : 'Search Up');
  return names.join(', ');
}

/** Which options Word greys out: wildcards take the case as typed and match no other way. */
export const optionDisabled = (key: keyof FindOptions, options: FindOptions): boolean =>
  options.wildcards && key !== 'wildcards';

/** A Special menu entry: its name and the code it types, or null for a separator. */
export type Special = readonly [label: string, code: string] | null;

const COMMON: Special[] = [
  ['Column Break', '^n'],
  ['Em Dash', '^+'],
  ['En Dash', '^='],
];
const HYPHENS: Special[] = [
  ['Nonbreaking Hyphen', '^~'],
  ['Nonbreaking Space', '^s'],
  ['Optional Hyphen', '^-'],
];

/** Word's Special menu for Find what: the ^ codes, or the wildcards when they're on. */
export function findSpecials(wildcards: boolean): Special[] {
  if (wildcards)
    return [
      ['Any Character', '?'],
      ['Character in Range', '[-]'],
      ['Beginning of Word', '<'],
      ['End of Word', '>'],
      ['Expression', '()'],
      ['Not', '[!]'],
      ['Num Occurrences', '{,}'],
      ['Previous 1 or More', '@'],
      ['0 or More Characters', '*'],
      null,
      ['Tab Character', '^t'],
      ['Caret Character', '^^'],
      ...COMMON,
      ['Graphic', '^g'],
      ['Manual Line Break', '^l'],
      ...HYPHENS,
    ];
  return [
    ['Paragraph Mark', '^p'],
    ['Tab Character', '^t'],
    ['Any Character', '^?'],
    ['Any Digit', '^#'],
    ['Any Letter', '^$'],
    ['Caret Character', '^^'],
    null,
    ...COMMON,
    ['Endnote Mark', '^e'],
    ['Field', '^d'],
    ['Footnote Mark', '^f'],
    ['Graphic', '^g'],
    ['Manual Line Break', '^l'],
    ...HYPHENS,
    ['White Space', '^w'],
  ];
}

/** Word's Special menu for Replace with: the codes a replacement can hold. */
export function replaceSpecials(wildcards: boolean): Special[] {
  return [
    ['Paragraph Mark', '^p'],
    ['Tab Character', '^t'],
    ['Caret Character', '^^'],
    null,
    ['Em Dash', '^+'],
    ['En Dash', '^='],
    wildcards ? ['Find What Expression', '\\'] : ['Find What Text', '^&'],
    ['Manual Line Break', '^l'],
    ...HYPHENS,
  ];
}

/** Types a code over a field's selection, returning the new text and where the caret goes. */
export function typeCode(
  value: string,
  start: number,
  end: number,
  code: string,
): { value: string; caret: number } {
  return { value: value.slice(0, start) + code + value.slice(end), caret: start + code.length };
}

/** What Word says when Find and Replace has something to tell. */
export const FIND_MESSAGES = {
  notFound: 'Writer finished searching the document. The search item was not found.',
  badPattern: 'The Find What text contains a Pattern Match expression which is not valid.',
  endDown:
    'Writer has reached the end of the document. Do you want to continue searching from the beginning?',
  endUp:
    'Writer has reached the beginning of the document. Do you want to continue searching from the end?',
  replaced: (count: number) => `All done. We made ${count} replacement${count === 1 ? '' : 's'}.`,
  highlighted: (count: number) =>
    `Writer found ${count} item${count === 1 ? '' : 's'} matching this criteria.`,
};
