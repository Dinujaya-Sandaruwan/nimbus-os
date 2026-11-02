import { useMemo, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import { Select } from '@/components/office/DialogFields';

import {
  functionInfo,
  functionsIn,
  allFunctionInfo,
  FUNCTION_CATEGORIES,
  type FunctionCategory,
} from '../../shared/engine/functionInfo';
import { cancelEdit } from '../../shared/store/editing';
import { insertFunctionCall } from '../../shared/store/formulaInsert';
import { useSheetsStore } from '../../shared/store/store';

import {
  noteFunctionUsed,
  openFunctionHelp,
  recentFunctions,
  searchFunctions,
  syntaxOf,
} from './catalog';
import styles from './Functions.module.css';

type Category = 'recommended' | 'recent' | 'all' | FunctionCategory;

const CATEGORY_OPTIONS: readonly (readonly [Category, string])[] = [
  ['recent', 'Most Recently Used'],
  ['all', 'All'],
  ...FUNCTION_CATEGORIES.map((category) => [category, category] as const),
];

/**
 * Insert Function (Shift+F3, or fx by the formula bar): find a function
 * by searching or by category, read what it does, and OK puts it in the
 * formula and opens Function Arguments on it.
 */
export function InsertFunction({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const [query, setQuery] = useState(
    'Type a brief description of what you want to do and then click Go',
  );
  const [typed, setTyped] = useState(false);
  const [category, setCategory] = useState<Category>('recent');
  const [found, setFound] = useState<string[]>([]);
  const names = useMemo(() => {
    if (category === 'recommended') return found;
    if (category === 'recent') return [...recentFunctions()];
    if (category === 'all') return allFunctionInfo().map((info) => info.name);
    return functionsIn(category);
  }, [category, found]);
  const [picked, setPicked] = useState(0);
  const name = names[Math.min(picked, names.length - 1)];
  const info = name ? functionInfo(name) : undefined;

  const go = () => {
    setFound(searchFunctions(typed ? query : ''));
    setCategory('recommended');
    setPicked(0);
  };
  const ok = () => {
    if (!name) return;
    onClose();
    noteFunctionUsed(name);
    insertFunctionCall(store, name);
  };
  const cancel = () => {
    onClose();
    if (store.getState().edit?.text === '=') cancelEdit(store);
  };
  const options: readonly (readonly [string, string])[] =
    category === 'recommended'
      ? [['recommended', 'Recommended'], ...CATEGORY_OPTIONS]
      : CATEGORY_OPTIONS;

  return (
    <Dialog
      title="Insert Function"
      onOk={ok}
      onCancel={cancel}
      width={460}
      buttons={
        <>
          <button
            type="button"
            className={styles.helpLink}
            disabled={!name}
            onClick={() => name && openFunctionHelp(name)}
          >
            Help on this function
          </button>
          <DialogButton primary disabled={!name} onClick={ok}>
            OK
          </DialogButton>
          <DialogButton onClick={cancel}>Cancel</DialogButton>
        </>
      }
    >
      <label className={styles.label} htmlFor="insert-function-search">
        Search for a function:
      </label>
      <div className={styles.searchRow}>
        <textarea
          id="insert-function-search"
          className={styles.search}
          rows={2}
          value={query}
          data-autofocus
          onFocus={(event) => event.target.select()}
          onChange={(event) => {
            setQuery(event.target.value);
            setTyped(true);
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            event.stopPropagation();
            go();
          }}
        />
        <DialogButton onClick={go}>Go</DialogButton>
      </div>
      <div className={styles.categoryRow}>
        <Select
          label="Or select a category:"
          value={category}
          options={options}
          onChange={(value) => {
            setCategory(value as Category);
            setPicked(0);
          }}
        />
      </div>
      <div className={styles.label} id="insert-function-list">
        Select a function:
      </div>
      <div
        className={styles.list}
        role="listbox"
        aria-labelledby="insert-function-list"
        tabIndex={0}
        onKeyDown={(event) => {
          const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
          if (!step) return;
          event.preventDefault();
          setPicked((index) => Math.max(0, Math.min(names.length - 1, index + step)));
        }}
      >
        {names.map((each, index) => (
          <div
            key={each}
            role="option"
            className={styles.option}
            aria-selected={each === name}
            ref={(option) => {
              if (option && each === name && 'scrollIntoView' in option)
                option.scrollIntoView({ block: 'nearest' });
            }}
            onClick={() => setPicked(index)}
            onDoubleClick={ok}
          >
            {each}
          </div>
        ))}
      </div>
      <div className={styles.about} aria-live="polite">
        {info ? (
          <>
            <strong>{syntaxOf(info)}</strong>
            <p>{info.description}</p>
          </>
        ) : (
          category === 'recommended' && <p>No functions match. Try a different description.</p>
        )}
      </div>
    </Dialog>
  );
}
