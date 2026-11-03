import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';

import { fuzzyMatch } from '../../shared/fuzzy';
import { noteTitle } from '../../shared/resolve';
import type { NoteTarget } from '../../shared/types';

import {
  completeLink,
  continueList,
  indentLines,
  linkQueryAt,
  wrapSelection,
  type Edit,
  type LinkQuery,
} from './editing';
import styles from './NoteEditor.module.css';

const MAX_SUGGESTIONS = 8;

export interface NoteEditorProps {
  text: string;
  /** Every change, as the person types. */
  onChange: (text: string) => void;
  /** All notes, for suggesting as a [[link is typed. */
  notes: readonly string[];
  /** The proportion of the way down to start at, when switching from reading. */
  startRatio?: number;
  /** Tells the pane how far down the text is, for carrying over on a switch. */
  onScrollRatio?: (ratio: number) => void;
  target?: NoteTarget | null;
}

/** Deprecated, yet still the only way to change a textarea that keeps undo working. */
function execInsert(text: string): boolean {
  try {
    /* eslint-disable @typescript-eslint/no-deprecated */
    return text ? document.execCommand('insertText', false, text) : document.execCommand('delete');
    /* eslint-enable @typescript-eslint/no-deprecated */
  } catch {
    return false;
  }
}

/** Applies a change so it lands in the browser's own undo, whenever that's possible. */
function applyEdit(area: HTMLTextAreaElement, edit: Edit, onChange: (text: string) => void) {
  area.focus();
  area.setSelectionRange(edit.from, edit.to);
  if (!execInsert(edit.text)) area.setRangeText(edit.text, edit.from, edit.to, 'end');
  area.setSelectionRange(edit.select.start, edit.select.end);
  onChange(area.value);
}

/** Where the caret is on screen, by drawing the text up to it in a hidden copy. */
function caretPosition(area: HTMLTextAreaElement, mirror: HTMLElement, at: number) {
  mirror.textContent = area.value.slice(0, at);
  const marker = document.createElement('span');
  marker.textContent = '​';
  mirror.append(marker);
  return {
    left: marker.offsetLeft - area.scrollLeft,
    top: marker.offsetTop - area.scrollTop + marker.offsetHeight,
  };
}

/** The note as text, with lists that continue themselves and [[ that suggests notes. */
export function NoteEditor({
  text,
  onChange,
  notes,
  startRatio,
  onScrollRatio,
  target,
}: NoteEditorProps) {
  const area = useRef<HTMLTextAreaElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const [link, setLink] = useState<LinkQuery | null>(null);
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const [picked, setPicked] = useState(0);

  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    if (startRatio) {
      element.scrollTop = startRatio * (element.scrollHeight - element.clientHeight);
    }
    element.focus({ preventScroll: true });
    // Only as the editor first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const element = area.current;
    if (!element || target?.line === undefined) return;
    const lines = element.value.split('\n');
    const at = lines.slice(0, target.line).join('\n').length + (target.line ? 1 : 0);
    element.setSelectionRange(at, at);
    const height = element.scrollHeight / Math.max(1, lines.length);
    element.scrollTop = Math.max(0, target.line * height - element.clientHeight / 2);
    // Only when asked to go somewhere.
  }, [target]);

  const suggestions = useMemo(() => {
    if (!link) return [];
    const scored: { rel: string; score: number }[] = [];
    for (const rel of notes) {
      const match = fuzzyMatch(link.query, noteTitle(rel));
      if (match) scored.push({ rel, score: match.score });
    }
    scored.sort((a, b) => b.score - a.score || a.rel.localeCompare(b.rel));
    return scored.slice(0, MAX_SUGGESTIONS).map(({ rel }) => rel);
  }, [link, notes]);

  const refreshLink = useCallback(() => {
    const element = area.current;
    if (!element || element.selectionStart !== element.selectionEnd) {
      setLink(null);
      return;
    }
    const found = linkQueryAt(element.value, element.selectionStart);
    setLink(found);
    if (found && mirror.current) {
      setPosition(caretPosition(element, mirror.current, element.selectionStart));
    }
    setPicked(0);
  }, []);

  const change = useCallback(
    (edit: Edit | null) => {
      if (!edit || !area.current) return false;
      applyEdit(area.current, edit, onChange);
      refreshLink();
      return true;
    },
    [onChange, refreshLink],
  );

  const complete = (rel: string) => {
    const element = area.current;
    if (!element || !link) return;
    change(completeLink(element.value, link, element.selectionStart, noteTitle(rel)));
    setLink(null);
  };

  const keyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const element = event.currentTarget;
    const selection = { start: element.selectionStart, end: element.selectionEnd };
    if (link && suggestions.length) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const by = event.key === 'ArrowDown' ? 1 : -1;
        setPicked((picked + by + suggestions.length) % suggestions.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        const rel = suggestions[picked];
        if (rel) complete(rel);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setLink(null);
        return;
      }
    }
    // Part way through composing a character, Enter belongs to the input method.
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter' && !event.shiftKey && !event.metaKey && !event.ctrlKey) {
      if (change(continueList(element.value, selection))) event.preventDefault();
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      change(indentLines(element.value, selection, event.shiftKey));
      return;
    }
    if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey) {
      const key = event.key.toLowerCase();
      const marker = key === 'b' ? '**' : key === 'i' ? '*' : null;
      if (marker) {
        event.preventDefault();
        change(wrapSelection(element.value, selection, marker));
      }
    }
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.column}>
        <div ref={mirror} className={`${styles.text} ${styles.mirror}`} aria-hidden="true" />
        <textarea
          ref={area}
          className={styles.text}
          value={text}
          aria-label="Note text"
          spellCheck
          onChange={(event) => {
            onChange(event.target.value);
            refreshLink();
          }}
          onKeyDown={keyDown}
          onClick={refreshLink}
          onBlur={() => setLink(null)}
          onScroll={(event) => {
            const element = event.currentTarget;
            const room = element.scrollHeight - element.clientHeight;
            onScrollRatio?.(room > 0 ? element.scrollTop / room : 0);
            if (link) setLink(null);
          }}
        />
        {link && suggestions.length > 0 && (
          <ul
            className={styles.suggest}
            style={{ left: position.left, top: position.top + 4 }}
            role="listbox"
            aria-label="Notes to link to"
          >
            {suggestions.map((rel, index) => (
              <li
                key={rel}
                role="option"
                aria-selected={index === picked}
                className={index === picked ? styles.picked : undefined}
                onMouseDown={(event) => {
                  // Keeps the focus, and with it the caret, in the text.
                  event.preventDefault();
                  complete(rel);
                }}
                onMouseEnter={() => setPicked(index)}
              >
                <span>{noteTitle(rel)}</span>
                {rel.includes('/') && (
                  <span className={styles.folder}>{rel.slice(0, rel.lastIndexOf('/'))}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
