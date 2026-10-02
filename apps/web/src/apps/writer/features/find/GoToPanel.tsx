import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';

import { DialogButton } from '@/components/office/Dialog';
import dialogStyles from '@/components/office/Dialog.module.css';

import { useWriter, useWriterStore } from '../../shared/editor/store';

import { findMemory, rememberGoTo } from './findDialog';
import styles from './FindReplaceDialog.module.css';
import {
  GO_TO_HINT,
  GO_TO_KINDS,
  currentTarget,
  goToKind,
  goToNames,
  goToTarget,
  goToTargets,
  namedTargets,
  parseGoTo,
  pickTarget,
  type GoToWhat,
} from './goTo';
import { HistoryField } from './HistoryField';
import { lineStarts } from './lines';

/**
 * Find and Replace's Go To tab (Ctrl+G or F5): pick what to go to, then
 * step to the next or previous one, or type which.
 */
export function GoToPanel({ onClose }: { onClose: () => void }) {
  const store = useWriterStore();
  const run = useWriter((state) => state.run);
  // Read again as the document changes, for the names a box lists.
  const editor = useWriter((state) => state.editor);
  const [what, setWhat] = useState<GoToWhat>(findMemory.goTo);
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const listId = useId();
  const kind = goToKind(what);

  useEffect(() => {
    input.current?.focus();
  }, []);

  useLayoutEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [what]);

  const names = kind.named ? goToNames(kind, goToTargets(editor, what)) : undefined;
  const typed = text.trim() !== '';
  const bookmark = kind.named === 'required';
  const numbered = !kind.named;
  const canGo = bookmark
    ? namedTargets(kind, goToTargets(editor, what), text).length > 0 && typed
    : !numbered || !typed || parseGoTo(text) !== null;

  const choose = (next: GoToWhat) => {
    rememberGoTo(next);
    setWhat(next);
    setText('');
  };

  /** Goes to the next or previous target, or the one the box names. */
  const go = (step: 1 | -1) => {
    const { view } = store.getState();
    const state = view?.state ?? store.getState().editor;
    const all = goToTargets(state, what, () => (view ? lineStarts(view) : []));
    const targets = kind.named ? namedTargets(kind, all, text) : all;
    const index = bookmark
      ? 0
      : pickTarget(
          targets.length,
          currentTarget(state, targets, kind.spans),
          numbered ? text : '',
          step,
        );
    const target = targets[index];
    if (target) run(goToTarget(target), false);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.target instanceof HTMLButtonElement) return;
    event.preventDefault();
    event.stopPropagation();
    if (canGo) go(1);
  };

  const onListKey = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const at = GO_TO_KINDS.indexOf(kind) + step;
    const next = GO_TO_KINDS[Math.min(GO_TO_KINDS.length - 1, Math.max(0, at))];
    if (next) choose(next.id);
  };

  return (
    <div className={styles.goToPanel} onKeyDown={onKeyDown}>
      <div className={styles.goTo}>
        <div className={styles.stack}>
          <span id={listId}>Go to what:</span>
          <div
            ref={list}
            className={styles.kinds}
            role="listbox"
            aria-labelledby={listId}
            tabIndex={0}
            onKeyDown={onListKey}
          >
            {GO_TO_KINDS.map((item) => (
              <div
                key={item.id}
                role="option"
                aria-selected={item.id === what}
                className={dialogStyles.pickerOption}
                onClick={() => choose(item.id)}
              >
                {item.label}
              </div>
            ))}
          </div>
        </div>
        <div className={styles.stack}>
          <HistoryField
            label={kind.prompt}
            value={text}
            history={names}
            listLabel={`${kind.label} names`}
            inputRef={input}
            autoFocus
            onChange={setText}
          />
          {numbered && <p className={styles.note}>{GO_TO_HINT}</p>}
        </div>
      </div>
      <div className={styles.row} data-end>
        <DialogButton disabled={bookmark || (numbered && typed)} onClick={() => go(-1)}>
          Previous
        </DialogButton>
        <DialogButton primary disabled={!canGo} onClick={() => go(1)}>
          {bookmark || (numbered && typed) ? 'Go To' : 'Next'}
        </DialogButton>
        <DialogButton onClick={onClose}>Close</DialogButton>
      </div>
    </div>
  );
}
