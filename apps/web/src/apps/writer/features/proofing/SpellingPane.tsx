import { useCallback, useEffect, useRef, useState } from 'react';

import { TaskPane } from '@/components/office/TaskPane';

import { Spinner } from '../../shared/editor/Spinner';
import { useWriter, useWriterStore } from '../../shared/editor/store';

import { addToDictionary, ignoreAll } from './personal';
import { contextOf, nextMisspelling } from './review';
import { spellerFor } from './speller';
import { caretAfterCheck, languageOf, replaceEveryWord, replaceWord, selectWord } from './spelling';
import styles from './SpellingPane.module.css';
import type { WordRange } from './words';

type Shown =
  | { kind: 'checking' }
  | { kind: 'done'; changed: number }
  | { kind: 'unsupported' }
  | { kind: 'failed' }
  | { kind: 'word'; range: WordRange; suggestions: string[] | null };

/** The pane's wait, saying what for. */
function Checking({ label }: { label: string }) {
  return (
    <div className={styles.waiting} role="status">
      <Spinner />
      <span>{label}</span>
    </div>
  );
}

/**
 * Word's Spelling pane: each word that isn't in the dictionary in turn,
 * in its sentence, with what it might have been.
 */
export function SpellingPane({ onClose }: { onClose: () => void }) {
  const store = useWriterStore();
  const [shown, setShown] = useState<Shown>({ kind: 'checking' });
  // The suggestion picked, for the word at that position.
  const [choice, setChoice] = useState<{ at: number; text: string } | null>(null);
  const editor = useWriter((state) => state.editor);
  const list = useRef<HTMLSelectElement>(null);
  const beganRef = useRef(store.getState().editor.selection.from);
  const changedRef = useRef(0);
  const turnRef = useRef(0);

  /** On to the next word and its corrections, each step showing as it comes. */
  const next = useCallback(
    async (from: number) => {
      const mine = ++turnRef.current;
      const { editor: now } = store.getState();
      const speller = spellerFor(languageOf(now));
      if (!speller) {
        setShown({ kind: 'unsupported' });
        return;
      }
      try {
        const range = await nextMisspelling(now.doc, speller, from, beganRef.current);
        if (mine !== turnRef.current) return;
        if (!range) {
          // Back to the page, or the word it last selected stays highlighted.
          store.getState().runBody(caretAfterCheck(from), true);
          setShown({ kind: 'done', changed: changedRef.current });
          return;
        }
        store.getState().runBody(selectWord(range), false);
        setShown({ kind: 'word', range, suggestions: null });
        const suggestions = await speller.suggest(range.word);
        if (mine === turnRef.current) setShown({ kind: 'word', range, suggestions });
      } catch {
        if (mine === turnRef.current) setShown({ kind: 'failed' });
      }
    },
    [store],
  );

  useEffect(() => {
    const start = beganRef.current;
    const opening = setTimeout(() => void next(start), 0);
    return () => clearTimeout(opening);
  }, [next]);

  const word = shown.kind === 'word' ? shown : null;
  const picked = word && choice?.at === word.range.from ? choice.text : null;
  const replacement = picked ?? word?.suggestions?.[0] ?? null;

  // The keyboard goes to the list, so Enter changes and the arrows choose.
  useEffect(() => list.current?.focus(), [word?.suggestions]);

  /** Whether the document still has the word where the pane found it, as it may have been edited. */
  const still = (range: WordRange) =>
    range.to <= editor.doc.content.size &&
    editor.doc.textBetween(range.from, range.to) === range.word;

  const change = () => {
    if (!word || !replacement) return;
    const { range } = word;
    if (still(range)) {
      store.getState().runBody(replaceWord(range, replacement), false);
      changedRef.current += 1;
    }
    void next(range.from + replacement.length);
  };

  const changeAll = () => {
    if (!word || !replacement) return;
    store.getState().runBody(replaceEveryWord(word.range.word, replacement), false);
    changedRef.current += 1;
    void next(word.range.from + replacement.length);
  };

  const context = word && still(word.range) ? contextOf(editor.doc, word.range) : null;

  return (
    <TaskPane title="Spelling" onClose={onClose}>
      <div className={styles.body}>
        {shown.kind === 'checking' && <Checking label="Checking the document…" />}
        {shown.kind === 'unsupported' && (
          <p className={styles.note}>
            Writer has dictionaries for English only, so this document&rsquo;s language can&rsquo;t
            be checked.
          </p>
        )}
        {shown.kind === 'failed' && (
          <p className={styles.note}>The dictionary couldn&rsquo;t be loaded. Try again later.</p>
        )}
        {shown.kind === 'done' && (
          <div className={styles.done}>
            <p className={styles.note}>
              {shown.changed > 0
                ? 'The spelling check is complete.'
                : 'The spelling check is complete. No errors found.'}
            </p>
            <button type="button" className={styles.button} data-default onClick={onClose}>
              Close
            </button>
          </div>
        )}
        {word && (
          <>
            <h3 className={styles.heading}>Not in dictionary</h3>
            <p className={styles.context}>
              {context ? (
                <>
                  {context.before}
                  <mark className={styles.word}>{context.word}</mark>
                  {context.after}
                </>
              ) : (
                <mark className={styles.word}>{word.range.word}</mark>
              )}
            </p>
            <h3 className={styles.heading}>Suggestions</h3>
            {word.suggestions === null ? (
              <Checking label="Finding suggestions…" />
            ) : word.suggestions.length === 0 ? (
              <p className={styles.note}>No suggestions</p>
            ) : (
              <select
                ref={list}
                className={styles.list}
                size={Math.min(6, Math.max(3, word.suggestions.length))}
                aria-label="Suggestions"
                value={replacement ?? ''}
                onChange={(event) => setChoice({ at: word.range.from, text: event.target.value })}
                onDoubleClick={change}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') change();
                }}
              >
                {word.suggestions.map((suggestion) => (
                  <option key={suggestion}>{suggestion}</option>
                ))}
              </select>
            )}
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.button}
                data-default
                disabled={!replacement}
                onClick={change}
              >
                Change
              </button>
              <button
                type="button"
                className={styles.button}
                disabled={!replacement}
                onClick={changeAll}
              >
                Change All
              </button>
              <button
                type="button"
                className={styles.button}
                onClick={() => void next(word.range.to)}
              >
                Ignore Once
              </button>
              <button
                type="button"
                className={styles.button}
                onClick={() => {
                  ignoreAll(word.range.word);
                  void next(word.range.to);
                }}
              >
                Ignore All
              </button>
              <button
                type="button"
                className={`${styles.button} ${styles.wide}`}
                onClick={() => {
                  addToDictionary(word.range.word);
                  void next(word.range.to);
                }}
              >
                Add to Dictionary
              </button>
            </div>
          </>
        )}
      </div>
    </TaskPane>
  );
}
