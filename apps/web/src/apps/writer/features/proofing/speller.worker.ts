import nspell from 'nspell';

import { rankSuggestions } from './rank';

export type SpellOp =
  | { op: 'load'; aff: string; dic: string }
  | { op: 'check'; words: string[] }
  | { op: 'suggest'; word: string };

export type SpellRequest = SpellOp & { id: number };

export interface SpellResponse {
  id: number;
  /** The misspelled words, or the suggestions, as asked. */
  words?: string[];
  error?: string;
}

/** Parsing a dictionary takes a second or two, and suggesting a moment each: not on the UI's time. */
let loaded: ReturnType<typeof nspell> | null = null;

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Couldn't load ${url}`);
  return response.text();
}

async function handle(request: SpellRequest): Promise<string[]> {
  if (request.op === 'load') {
    const [aff, dic] = await Promise.all([fetchText(request.aff), fetchText(request.dic)]);
    loaded = nspell({ aff, dic });
    return [];
  }
  if (!loaded) throw new Error('No dictionary loaded');
  const speller = loaded;
  return request.op === 'check'
    ? request.words.filter((word) => !speller.correct(word))
    : rankSuggestions(request.word, speller.suggest(request.word));
}

self.onmessage = (event: MessageEvent<SpellRequest>) => {
  const { id } = event.data;
  handle(event.data).then(
    (words) => self.postMessage({ id, words } satisfies SpellResponse),
    (error: unknown) => self.postMessage({ id, error: String(error) } satisfies SpellResponse),
  );
};
