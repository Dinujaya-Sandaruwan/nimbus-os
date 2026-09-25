import { FileText, Globe, Lock, Search, Star } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { displayAddress } from '@/lib/address';
import { suggestions, useBrowsingStore } from '@/stores/browsing';

import { Favicon } from './pages';
import styles from './Web.module.css';

interface AddressBarProps {
  url: string;
  /** Changing this focuses the field (new tab, Open Location). */
  focusToken: number;
  /** Called with typed text, or with a chosen suggestion's address. */
  onNavigate: (text: string) => void;
  /** Where focus goes after submitting, so the app's shortcuts keep working. */
  onDone: () => void;
}

function Indicator({ url }: { url: string }) {
  if (url.startsWith('https:')) return <Lock size={12} aria-label="Secure connection" />;
  if (url.startsWith('file:')) return <FileText size={12} aria-label="Local file" />;
  if (url.startsWith('http:')) return <Globe size={12} aria-label="Not secure" />;
  return <Search size={12} />;
}

export function AddressBar({ url, focusToken, onNavigate, onDone }: AddressBarProps) {
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [highlight, setHighlight] = useState(-1);
  const history = useBrowsingStore((s) => s.history);
  const bookmarks = useBrowsingStore((s) => s.bookmarks);

  useEffect(() => {
    if (!focusToken) return;
    input.current?.focus();
    input.current?.select();
  }, [focusToken]);

  const editing = draft !== null;
  const shown = editing ? draft : displayAddress(url);
  const items =
    editing && draft.trim() && draft !== url ? suggestions(draft, history, bookmarks) : [];

  const submit = (text: string) => {
    setDraft(null);
    setHighlight(-1);
    onDone();
    onNavigate(text);
  };

  return (
    <div className={styles.address} data-editing={editing || undefined}>
      <span className={styles.addressIcon}>
        <Indicator url={url} />
      </span>
      <input
        ref={input}
        aria-label="Address"
        placeholder="Search or enter website"
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        value={shown}
        onFocus={(event) => {
          setDraft(url.startsWith('nimbus:') ? '' : url);
          const target = event.currentTarget;
          requestAnimationFrame(() => target.select());
        }}
        onBlur={() => {
          setDraft(null);
          setHighlight(-1);
        }}
        onChange={(event) => {
          setDraft(event.target.value);
          setHighlight(-1);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            const chosen = items[highlight];
            submit(chosen ? chosen.url : (draft ?? ''));
          } else if (event.key === 'Escape') {
            event.preventDefault();
            setDraft(null);
            onDone();
          } else if (event.key === 'ArrowDown' && items.length) {
            event.preventDefault();
            setHighlight((h) => (h + 1) % items.length);
          } else if (event.key === 'ArrowUp' && items.length) {
            event.preventDefault();
            setHighlight((h) => (h <= 0 ? items.length - 1 : h - 1));
          }
        }}
      />
      {items.length > 0 && (
        <ul className={styles.suggestions} role="listbox" aria-label="Suggestions">
          {items.map((item, index) => (
            <li
              key={item.url}
              role="option"
              aria-selected={index === highlight}
              // Keep focus in the field so blur does not close the list first.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => submit(item.url)}
            >
              <Favicon url={item.url} />
              <span className={styles.suggestionTitle}>{item.title}</span>
              <span className={styles.suggestionUrl}>{displayAddress(item.url)}</span>
              {item.bookmark && <Star size={11} fill="currentColor" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
