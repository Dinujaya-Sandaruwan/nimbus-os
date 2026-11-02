import enAff from '../../../../../node_modules/dictionary-en/index.aff?url';
import enDic from '../../../../../node_modules/dictionary-en/index.dic?url';
import gbAff from '../../../../../node_modules/dictionary-en-gb/index.aff?url';
import gbDic from '../../../../../node_modules/dictionary-en-gb/index.dic?url';

import type { SpellOp, SpellRequest, SpellResponse } from './speller.worker';
import { normalWord } from './words';

/** What checks words, however it does it. */
export interface Speller {
  /** Those of the words that aren't in the dictionary. */
  check(words: readonly string[]): Promise<Set<string>>;
  suggest(word: string): Promise<string[]>;
}

const DICTIONARIES = {
  'en-US': { aff: enAff, dic: enDic },
  'en-GB': { aff: gbAff, dic: gbDic },
};

type Dictionary = keyof typeof DICTIONARIES;

/** Which dictionary a language is checked with: American for North America, else British. */
export function dictionaryFor(lang: string): Dictionary | null {
  const [language, region] = lang.split('-');
  if (language?.toLowerCase() !== 'en') return null;
  return region === 'US' || region === 'CA' || region === 'PH' ? 'en-US' : 'en-GB';
}

/** Asks a worker with one dictionary loaded, remembering what it said about each word. */
function workerSpeller(dictionary: Dictionary): Speller {
  const known = new Map<string, boolean>();
  const suggestions = new Map<string, Promise<string[]>>();
  const pending = new Map<number, { resolve: (w: string[]) => void; reject: (e: Error) => void }>();
  let nextId = 1;
  const worker = new Worker(new URL('./speller.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (event: MessageEvent<SpellResponse>) => {
    const waiting = pending.get(event.data.id);
    pending.delete(event.data.id);
    if (event.data.error !== undefined) waiting?.reject(new Error(event.data.error));
    else waiting?.resolve(event.data.words ?? []);
  };

  const ask = (op: SpellOp) =>
    new Promise<string[]>((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      worker.postMessage({ ...op, id } satisfies SpellRequest);
    });

  const ready = ask({ op: 'load', ...DICTIONARIES[dictionary] });

  return {
    async check(words) {
      const unknown = [...new Set(words.map(normalWord))].filter((word) => !known.has(word));
      if (unknown.length) {
        await ready;
        const wrong = new Set(await ask({ op: 'check', words: unknown }));
        for (const word of unknown) known.set(word, !wrong.has(word));
      }
      return new Set(words.filter((word) => known.get(normalWord(word)) === false));
    },
    suggest(word) {
      let found = suggestions.get(word);
      if (!found) {
        found = ready.then(() => ask({ op: 'suggest', word: normalWord(word) }));
        suggestions.set(word, found);
      }
      return found;
    },
  };
}

const spellers = new Map<Dictionary, Speller>();

/** The speller for a language, shared by every window; null without a dictionary for it. */
export function spellerFor(lang: string): Speller | null {
  const dictionary = dictionaryFor(lang);
  if (!dictionary) return null;
  let speller = spellers.get(dictionary);
  if (!speller) {
    speller = workerSpeller(dictionary);
    spellers.set(dictionary, speller);
  }
  return speller;
}
