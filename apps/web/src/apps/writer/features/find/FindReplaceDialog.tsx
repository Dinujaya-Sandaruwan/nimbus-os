import { ChevronDown } from 'lucide-react';
import { useRef, useState } from 'react';
import type { EditorState, Transaction } from 'prosemirror-state';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import dialogStyles from '@/components/office/Dialog.module.css';
import { useContextMenu } from '@/shell/menu/context-menu';

import { useWriter, useWriterStore } from '../../shared/editor/store';

import { selectedQuery } from './commands';
import {
  FIND_MESSAGES,
  findMemory,
  findSpecials,
  optionsSummary,
  remember,
  replaceSpecials,
  typeCode,
  type FindTab,
  type SearchDirection,
} from './findDialog';
import styles from './FindReplaceDialog.module.css';
import { GoToPanel } from './GoToPanel';
import { searchOf, setSearch } from './highlight';
import { HistoryField } from './HistoryField';
import { findNext, replaceAll, replaceNext, type FindResult } from './replace';
import { findAll, findPattern } from './search';
import { SearchOptions } from './SearchOptions';

const TABS = [
  { id: 'find', label: 'Find' },
  { id: 'replace', label: 'Replace' },
  { id: 'goto', label: 'Go To' },
] as const;

const openingTab = (target: string | null): FindTab =>
  target === 'replace' || target === 'goto' ? target : 'find';

/** A message box over the dialog; with `onYes` it asks, with Yes and No. */
interface Message {
  text: string;
  onYes?: () => void;
}

/**
 * Word's Find and Replace (Ctrl+H, or Advanced Find): it stays open
 * beside the document, stepping through matches, replacing them one at a
 * time or all at once, with More's options for how to match. Its Go To
 * tab (Ctrl+G) moves to a page, heading, table and the like.
 */
export function FindReplaceDialog({ onClose }: { onClose: () => void }) {
  const store = useWriterStore();
  const target = useWriter((state) => state.dialogTarget);
  const run = useWriter((state) => state.run);
  const editorState = () => {
    const { view, editor } = store.getState();
    return view?.state ?? editor;
  };
  const [tab, setTab] = useState<FindTab>(() => openingTab(target));
  const [query, setQuery] = useState(() => {
    const state = editorState();
    return selectedQuery(state) ?? (searchOf(state).query || (findMemory.finds[0] ?? ''));
  });
  const [replacement, setReplacement] = useState(findMemory.replaces[0] ?? '');
  const [options, setOptions] = useState(() => searchOf(editorState()).options);
  const [direction, setDirection] = useState(findMemory.direction);
  const [more, setMore] = useState(findMemory.more);
  // Cancel turns to Close once the dialog has done something, as Word's does.
  const [acted, setActed] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const findInput = useRef<HTMLInputElement>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const [lastField, setLastField] = useState<'find' | 'replace'>('find');

  const backwards = direction === 'up';
  const wrap = direction === 'all';

  /** Readies a search: remembers it, checks a wildcard pattern, and shares it with the pane. */
  const begin = (): boolean => {
    setActed(true);
    setNote(null);
    remember(findMemory.finds, query);
    if (options.wildcards && !findPattern(query, options)) {
      setMessage({ text: FIND_MESSAGES.badPattern });
      return false;
    }
    run(setSearch({ query, options }), false);
    return true;
  };

  /** Runs a step against the document and says what it did. */
  const step = (act: (state: EditorState) => { result: FindResult; tr?: Transaction }) => {
    let result = 'none' as FindResult;
    run((state, dispatch) => {
      const done = act(state);
      result = done.result;
      if (done.tr) dispatch?.(done.tr);
      return true;
    }, false);
    return result;
  };

  /** Tells of nothing found, or asks to go round from the end the search reached. */
  const answer = (result: FindResult) => {
    if (result === 'none') setMessage({ text: FIND_MESSAGES.notFound });
    else if (result === 'end')
      setMessage({
        text: backwards ? FIND_MESSAGES.endUp : FIND_MESSAGES.endDown,
        onYes: () => answer(step((state) => findNext(state, query, options, backwards))),
      });
  };

  const onFindNext = () => {
    if (begin()) answer(step((state) => findNext(state, query, options, backwards, wrap)));
  };

  const onReplace = () => {
    if (!begin()) return;
    remember(findMemory.replaces, replacement);
    answer(step((state) => replaceNext(state, query, replacement, options, backwards, wrap)));
  };

  const onReplaceAll = () => {
    if (!begin()) return;
    remember(findMemory.replaces, replacement);
    const count = findAll(editorState().doc, query, options).length;
    if (count) run(replaceAll(query, replacement, options), false);
    setMessage({ text: count ? FIND_MESSAGES.replaced(count) : FIND_MESSAGES.notFound });
  };

  const highlightMenu = (x: number, y: number) =>
    useContextMenu.getState().open({ x, y }, [
      {
        label: 'Highlight All',
        disabled: !query,
        onSelect: () => {
          if (!begin()) return;
          run(setSearch({ query, options, highlight: true }), false);
          setNote(FIND_MESSAGES.highlighted(searchOf(editorState()).matches.length));
        },
      },
      {
        label: 'Clear Highlighting',
        onSelect: () => {
          run(setSearch({ highlight: false }), false);
          setNote(null);
        },
      },
    ]);

  /** Types a Special code into Find what, or into Replace with when it was in use last. */
  const onSpecial = (code: string) => {
    const field = tab === 'find' ? 'find' : lastField;
    const input = (field === 'find' ? findInput : replaceInput).current;
    const value = field === 'find' ? query : replacement;
    const typed = typeCode(
      value,
      input?.selectionStart ?? value.length,
      input?.selectionEnd ?? value.length,
      code,
    );
    (field === 'find' ? setQuery : setReplacement)(typed.value);
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(typed.caret, typed.caret);
    });
  };

  const closeMessage = () => {
    setMessage(null);
    findInput.current?.focus();
  };

  const summary = optionsSummary(options, direction);

  return (
    <>
      <Dialog
        title="Find and Replace"
        width={470}
        modeless
        tabs={TABS}
        tab={tab}
        onTab={(id) => {
          setTab(id as FindTab);
          setNote(null);
          requestAnimationFrame(() => findInput.current?.focus());
        }}
        onOk={() => {
          if (query && tab !== 'goto') onFindNext();
        }}
        onCancel={onClose}
        buttons={null}
      >
        {tab === 'goto' ? (
          <GoToPanel onClose={onClose} />
        ) : (
          <>
            <div className={styles.fields}>
              <HistoryField
                label="Find what:"
                value={query}
                history={findMemory.finds}
                inputRef={findInput}
                autoFocus
                onChange={setQuery}
                onFocus={() => setLastField('find')}
              />
              {summary && (
                <>
                  <span>Options:</span>
                  <span className={styles.summary}>{summary}</span>
                </>
              )}
              {tab === 'replace' && (
                <HistoryField
                  label="Replace with:"
                  value={replacement}
                  history={findMemory.replaces}
                  inputRef={replaceInput}
                  onChange={setReplacement}
                  onFocus={() => setLastField('replace')}
                />
              )}
            </div>
            {note && (
              <div className={styles.note} role="status">
                {note}
              </div>
            )}
            <div className={styles.row}>
              <DialogButton
                onClick={() => {
                  findMemory.more = !more;
                  setMore(!more);
                }}
              >
                {more ? '<< Less' : 'More >>'}
              </DialogButton>
              {tab === 'find' ? (
                <button
                  type="button"
                  className={dialogStyles.button}
                  aria-haspopup="menu"
                  onClick={(event) => {
                    const box = event.currentTarget.getBoundingClientRect();
                    highlightMenu(box.left, box.bottom + 2);
                  }}
                >
                  Reading Highlight <ChevronDown size={10} />
                </button>
              ) : (
                <>
                  <DialogButton disabled={!query} onClick={onReplace}>
                    Replace
                  </DialogButton>
                  <DialogButton disabled={!query} onClick={onReplaceAll}>
                    Replace All
                  </DialogButton>
                </>
              )}
              <DialogButton primary disabled={!query} onClick={onFindNext}>
                Find Next
              </DialogButton>
              <DialogButton onClick={onClose}>{acted ? 'Close' : 'Cancel'}</DialogButton>
            </div>
            {more && (
              <SearchOptions
                title={tab === 'find' ? 'Find' : 'Replace'}
                options={options}
                direction={direction}
                specials={
                  tab === 'replace' && lastField === 'replace'
                    ? replaceSpecials(options.wildcards)
                    : findSpecials(options.wildcards)
                }
                onOptions={setOptions}
                onDirection={(value: SearchDirection) => {
                  findMemory.direction = value;
                  setDirection(value);
                }}
                onSpecial={onSpecial}
              />
            )}
          </>
        )}
      </Dialog>
      {message && (
        <Dialog
          title="Writer"
          width={360}
          onOk={() => {
            closeMessage();
            message.onYes?.();
          }}
          onCancel={closeMessage}
          buttons={
            message.onYes ? (
              <>
                <DialogButton
                  primary
                  onClick={() => {
                    closeMessage();
                    message.onYes?.();
                  }}
                >
                  Yes
                </DialogButton>
                <DialogButton onClick={closeMessage}>No</DialogButton>
              </>
            ) : (
              <DialogButton primary onClick={closeMessage}>
                OK
              </DialogButton>
            )
          }
        >
          <p style={{ margin: 0 }}>{message.text}</p>
        </Dialog>
      )}
    </>
  );
}
