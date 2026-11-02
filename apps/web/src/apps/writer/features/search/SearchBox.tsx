import { CircleHelp, FileSearch, Search, SquareMousePointer } from 'lucide-react';
import { useId, useMemo, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';

import { screenTip } from '@/components/office/keys';
import { keyTip } from '@/components/office/ribbonControls';

import {
  readActions,
  searchActions,
  TAB_ATTRIBUTE,
  TAB_LABEL_ATTRIBUTE,
  type SearchAction,
} from './actions';
import { SEARCH_KEY } from './key';
import { runAction } from './run';
import styles from './Search.module.css';

interface Tab {
  id: string;
  label: string;
  content: ReactNode;
}

interface Props {
  /** The ribbon's tabs, whose commands the box finds. */
  tabs: readonly Tab[];
  /** The ribbon the commands are clicked in. */
  ribbon: () => HTMLElement | null;
  onFind: (query: string) => void;
  onHelp: (query: string) => void;
  /** Gives the document back the focus. */
  onLeave: () => void;
  inputRef?: Ref<HTMLInputElement>;
}

type Item = { kind: 'action'; action: SearchAction } | { kind: 'find' } | { kind: 'help' };

/**
 * Word's Search box in the title bar: it finds the ribbon's commands by
 * name and runs them, and offers to find the words in the document or
 * look them up in Help.
 */
export function SearchBox({ tabs, ribbon, onFind, onHelp, onLeave, inputRef }: Props) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [actions, setActions] = useState<readonly SearchAction[]>([]);
  // Each time the box takes the focus, every tab is rendered out of sight to read its commands.
  const [reading, setReading] = useState(false);
  const list = useId();

  const text = query.trim();
  const found = useMemo(() => searchActions(actions, text), [actions, text]);
  const items: Item[] = text
    ? [
        ...found.map((action): Item => ({ kind: 'action', action })),
        { kind: 'find' },
        { kind: 'help' },
      ]
    : [];
  const shown = open && items.length > 0;

  const read = (root: HTMLDivElement | null) => {
    if (!root) return;
    setActions(readActions(root));
    setReading(false);
  };

  const close = () => {
    setOpen(false);
    setQuery('');
    setActive(0);
  };

  const choose = (item: Item) => {
    close();
    onLeave();
    if (item.kind === 'find') onFind(text);
    else if (item.kind === 'help') onHelp(text);
    else {
      const root = ribbon();
      if (root) void runAction(root, item.action);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!items.length) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setOpen(true);
      setActive((index) => (index + step + items.length) % items.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const item = items[active];
      if (item) choose(item);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (query) close();
      else onLeave();
    }
  };

  const optionId = (index: number) => `${list}-${index}`;

  return (
    <div className={styles.search} data-no-drag>
      <Search className={styles.glass} size={14} aria-hidden />
      <input
        ref={inputRef}
        className={styles.box}
        type="search"
        role="combobox"
        placeholder="Search"
        aria-label="Search"
        {...keyTip('Q')}
        title={screenTip('Search', SEARCH_KEY, 'Find commands, words in the document and help.')}
        aria-expanded={shown}
        aria-controls={list}
        aria-autocomplete="list"
        aria-activedescendant={shown ? optionId(active) : undefined}
        spellCheck={false}
        autoComplete="off"
        value={query}
        onFocus={() => {
          setReading(true);
          setOpen(true);
        }}
        onBlur={close}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      {shown && (
        <div id={list} className={styles.results} role="listbox" aria-label="Search results">
          {items.map((item, index) => {
            return (
              <div key={item.kind === 'action' ? item.action.label : item.kind}>
                {index === 0 && item.kind === 'action' && (
                  <div className={styles.heading}>Actions</div>
                )}
                {item.kind === 'find' && <div className={styles.heading}>Find in Document</div>}
                {item.kind === 'help' && <div className={styles.heading}>Help</div>}
                <div
                  id={optionId(index)}
                  className={styles.item}
                  role="option"
                  aria-selected={index === active}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseMove={() => setActive(index)}
                  onClick={() => choose(item)}
                >
                  <ItemContent item={item} query={text} />
                </div>
              </div>
            );
          })}
        </div>
      )}
      {reading && (
        <div ref={read} hidden>
          {tabs.map((tab) => (
            <div key={tab.id} {...{ [TAB_ATTRIBUTE]: tab.id, [TAB_LABEL_ATTRIBUTE]: tab.label }}>
              {tab.content}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ItemContent({ item, query }: { item: Item; query: string }) {
  if (item.kind === 'find')
    return (
      <>
        <FileSearch className={styles.icon} size={15} aria-hidden />
        <span className={styles.label}>"{query}"</span>
      </>
    );
  if (item.kind === 'help')
    return (
      <>
        <CircleHelp className={styles.icon} size={15} aria-hidden />
        <span className={styles.label}>Get Help on "{query}"</span>
      </>
    );
  const { action } = item;
  return (
    <>
      <SquareMousePointer className={styles.icon} size={15} aria-hidden />
      <span className={styles.label}>{action.label}</span>
      <span className={styles.where}>
        {action.keys || [action.tabLabel, action.group].filter(Boolean).join(' › ')}
      </span>
    </>
  );
}
