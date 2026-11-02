import type { Command, EditorState } from 'prosemirror-state';

import type { MenuEntry } from '@/shell/menu/types';

import { addToDictionary, ignoreAll } from './personal';
import { spellerFor } from './speller';
import { languageOf, misspellingAt, replaceWord } from './spelling';
import type { WordRange } from './words';

/** How many corrections the menu offers, as Word's does. */
const MENU_SUGGESTIONS = 5;

/** The corrections for an underlined word, heading the menu, then what else to do with it. */
export function spellingEntries(
  range: WordRange,
  suggestions: readonly string[] | null,
  run: (command: Command) => void,
): MenuEntry[] {
  const offered: MenuEntry[] =
    suggestions === null
      ? [{ label: 'Finding suggestions…', disabled: true }]
      : suggestions.length
        ? suggestions.slice(0, MENU_SUGGESTIONS).map((suggestion) => ({
            label: suggestion,
            onSelect: () => run(replaceWord(range, suggestion)),
          }))
        : [{ label: 'No suggestions', disabled: true }];
  return [
    ...offered,
    { label: 'Ignore All', onSelect: () => ignoreAll(range.word) },
    { label: 'Add to Dictionary', onSelect: () => addToDictionary(range.word) },
  ];
}

/** The underlined word a right-click landed on, and its corrections on the way. */
export function spellingAtMenu(
  state: EditorState,
): { range: WordRange; suggestions: Promise<string[]> } | null {
  const range = misspellingAt(state);
  const speller = range && spellerFor(languageOf(state));
  return range && speller ? { range, suggestions: speller.suggest(range.word) } : null;
}
