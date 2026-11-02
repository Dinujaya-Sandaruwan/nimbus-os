import { ChevronDown } from 'lucide-react';
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';

import { screenTip } from './keys';
import { Popover } from './Popover';
import styles from './Ribbon.module.css';

export interface ComboOption {
  value: string;
  text: string;
  /** Set in grey at the right, as "(Body)" is beside a theme font. */
  hint?: string;
  /** How the option draws, e.g. a font list showing each font in itself. */
  style?: CSSProperties;
  selected?: boolean;
}

export interface ComboSection {
  title?: string;
  options: ComboOption[];
}

interface Props {
  label: string;
  /** What the box shows when not being typed in; empty for a mixed selection. */
  value: string;
  width: number;
  keys?: string;
  tip?: string;
  sections: () => ComboSection[];
  /** An option picked from the list. */
  onPick: (value: string) => void;
  /** Text typed and confirmed with Enter. */
  onCommit: (text: string) => void;
  /** Called when the box is done with, to hand focus back to the document. */
  onDone: () => void;
  /** Completes typed text in place, as the font box finishes a font's name. */
  complete?: (text: string) => string | undefined;
}

const optionText = (option: ComboOption) =>
  option.hint ? `${option.text} ${option.hint}` : option.text;

/**
 * The ribbon's editable dropdowns, as the font and size boxes: type and
 * press Enter, or pick from the list with the mouse or arrow keys.
 */
export function ComboBox({
  label,
  value,
  width,
  keys,
  tip,
  sections,
  onPick,
  onCommit,
  onDone,
  complete,
}: Props) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const completion = useRef<[number, number] | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [shown, setShown] = useState<ComboSection[] | null>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [active, setActive] = useState(-1);

  const options = shown?.flatMap((section) => section.options) ?? [];
  const open = shown !== null;
  const activeOption = open ? options[active] : undefined;

  const openList = () => {
    const next = sections();
    setAnchor(root.current);
    setShown(next);
    setActive(next.flatMap((section) => section.options).findIndex((option) => option.selected));
  };

  const finish = () => {
    setDraft(null);
    setShown(null);
    onDone();
  };

  const pick = (option: ComboOption) => {
    onPick(option.value);
    finish();
  };

  useLayoutEffect(() => {
    const range = completion.current;
    if (!range || !input.current) return;
    input.current.setSelectionRange(range[0], range[1]);
    completion.current = null;
  }, [draft]);

  useLayoutEffect(() => {
    list.current?.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault();
        if (!open) {
          openList();
          return;
        }
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setDraft(null);
        setActive((index) => Math.min(options.length - 1, Math.max(0, index + step)));
        return;
      }
      case 'Enter': {
        event.preventDefault();
        const option = options[active];
        if (open && option && draft === null) pick(option);
        else {
          if (draft?.trim() && draft !== value) onCommit(draft.trim());
          finish();
        }
        return;
      }
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        finish();
        return;
      case 'Tab':
        setShown(null);
        return;
    }
  };

  const sectionStart = (sectionIndex: number) =>
    (shown ?? [])
      .slice(0, sectionIndex)
      .reduce((count, section) => count + section.options.length, 0);

  return (
    <div ref={root} className={styles.combo} data-open={open || undefined} style={{ width }}>
      <input
        ref={input}
        className={styles.comboInput}
        aria-label={label}
        role="combobox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        title={screenTip(label, keys, tip)}
        value={draft ?? (activeOption ? optionText(activeOption) : value)}
        spellCheck={false}
        onFocus={(event) => event.target.select()}
        onBlur={() => {
          setDraft(null);
          setShown(null);
        }}
        onChange={(event) => {
          const text = event.target.value;
          // Autofill and scripts fire plain input events, with no inputType.
          const typing = (event.nativeEvent as Partial<InputEvent>).inputType?.startsWith('insert');
          const whole = typing && event.target.selectionEnd === text.length && complete?.(text);
          if (whole && whole.length > text.length) {
            completion.current = [text.length, whole.length];
            setDraft(text + whole.slice(text.length));
          } else setDraft(text);
          const typed = text.toLowerCase();
          setActive(
            typed ? options.findIndex((option) => option.text.toLowerCase().startsWith(typed)) : -1,
          );
        }}
        onKeyDown={onKeyDown}
      />
      <button
        type="button"
        className={styles.comboArrow}
        aria-label={`${label} list`}
        tabIndex={-1}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          if (open) setShown(null);
          else {
            input.current?.focus();
            openList();
          }
        }}
      >
        <ChevronDown size={10} />
      </button>
      {open && anchor && (
        <Popover anchor={anchor} onClose={() => setShown(null)} label={label}>
          <div ref={list} id={id} role="listbox" aria-label={label} className={styles.list}>
            {shown.map((section, sectionIndex) => (
              <div key={section.title ?? sectionIndex} role="group" aria-label={section.title}>
                {section.title && <div className={styles.listTitle}>{section.title}</div>}
                {section.options.map((option, optionIndex) => {
                  const at = sectionStart(sectionIndex) + optionIndex;
                  return (
                    <div
                      key={option.value}
                      id={`${id}-${at}`}
                      role="option"
                      aria-selected={option.selected ?? false}
                      className={styles.option}
                      data-active={at === active || undefined}
                      onMouseEnter={() => setActive(at)}
                      onClick={() => pick(option)}
                    >
                      <span style={option.style}>{option.text}</span>
                      {option.hint && <span className={styles.optionHint}>{option.hint}</span>}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </Popover>
      )}
    </div>
  );
}
