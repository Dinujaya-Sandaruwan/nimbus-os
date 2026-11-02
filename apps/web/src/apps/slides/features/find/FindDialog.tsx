/** Find and Replace, which floats over the slides so they can still be seen. */
import { useId, useRef, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import { Check, Field } from '@/components/office/DialogFields';

import { useSlidesApi } from '../../shared/store/store';

import styles from './Find.module.css';
import { findMatches, replaceMatches, type Match } from './findText';

export function FindDialog({ onClose }: { onClose: () => void }) {
  const store = useSlidesApi();
  const findId = useId();
  const replaceId = useId();
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [status, setStatus] = useState('');
  // The match on show: Replace only touches what's been shown.
  const current = useRef<Match | null>(null);

  const options = { query, matchCase, wholeWord };
  const matches = () => findMatches(store.getState().deck, options);
  const changed = (set: (value: string) => void) => (value: string) => {
    current.current = null;
    setStatus('');
    set(value);
  };

  const show = (found: Match, all: readonly Match[]) => {
    current.current = found;
    const state = store.getState();
    state.setCurrent(found.slideId);
    state.select([found.elementId]);
    const number = state.deck.slides.findIndex((slide) => slide.id === found.slideId) + 1;
    setStatus(
      `${String(all.indexOf(found) + 1)} of ${String(all.length)}, on slide ${String(number)}`,
    );
  };

  /** The first match after one, going round to the first; slide order, then place. */
  const next = (all: readonly Match[], after: Match | null): Match | undefined => {
    if (!after) return all[0];
    const at = all.findIndex(
      (match) =>
        match.slideId === after.slideId &&
        match.elementId === after.elementId &&
        match.body === after.body &&
        match.para === after.para &&
        match.start === after.start,
    );
    return all[at + 1] ?? all[0];
  };

  const findNext = () => {
    const all = matches();
    const found = next(all, current.current);
    if (found) show(found, all);
    else {
      current.current = null;
      setStatus('Nothing found.');
    }
  };

  const replace = () => {
    const shown = current.current;
    const all = matches();
    const live =
      shown &&
      all.find(
        (match) =>
          match.slideId === shown.slideId &&
          match.elementId === shown.elementId &&
          match.body === shown.body &&
          match.para === shown.para &&
          match.start === shown.start,
      );
    if (!live) {
      findNext();
      return;
    }
    store.getState().commit((deck) => replaceMatches(deck, [live], replacement), 'Replace');
    const rest = matches();
    const following =
      rest.find(
        (match) =>
          match.slideId === live.slideId &&
          match.elementId === live.elementId &&
          match.body === live.body &&
          match.para === live.para &&
          match.start >= live.start + replacement.length,
      ) ??
      rest.find((match) => rest.indexOf(match) >= all.indexOf(live)) ??
      rest[0];
    if (following) show(following, rest);
    else {
      current.current = null;
      setStatus('Replaced the last one.');
    }
  };

  const replaceAll = () => {
    const all = matches();
    current.current = null;
    if (!all.length) {
      setStatus('Nothing found.');
      return;
    }
    store.getState().commit((deck) => replaceMatches(deck, all, replacement), 'Replace All');
    setStatus(`Replaced ${String(all.length)} ${all.length === 1 ? 'time' : 'times'}.`);
  };

  return (
    <Dialog
      modeless
      title="Find and Replace"
      width={380}
      onOk={findNext}
      onCancel={onClose}
      buttons={
        <>
          <span className={styles.status} role="status">
            {status}
          </span>
          <DialogButton primary disabled={!query} onClick={findNext}>
            Find Next
          </DialogButton>
          <DialogButton disabled={!query} onClick={replace}>
            Replace
          </DialogButton>
          <DialogButton disabled={!query} onClick={replaceAll}>
            Replace All
          </DialogButton>
          <DialogButton onClick={onClose}>Close</DialogButton>
        </>
      }
    >
      <div className={styles.fields}>
        <Field label="Find what" htmlFor={findId}>
          <input
            id={findId}
            className={styles.input}
            autoFocus
            value={query}
            onChange={(event) => changed(setQuery)(event.target.value)}
          />
        </Field>
        <Field label="Replace with" htmlFor={replaceId}>
          <input
            id={replaceId}
            className={styles.input}
            value={replacement}
            onChange={(event) => setReplacement(event.target.value)}
          />
        </Field>
        <Check
          label="Match case"
          checked={matchCase}
          onChange={(value) => {
            current.current = null;
            setStatus('');
            setMatchCase(value);
          }}
        />
        <Check
          label="Find whole words only"
          checked={wholeWord}
          onChange={(value) => {
            current.current = null;
            setStatus('');
            setWholeWord(value);
          }}
        />
      </div>
    </Dialog>
  );
}
