import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';

import { fontStack } from '../../shared/model/fonts';

import { COLUMNS, glyph, hexCode, SYMBOLS } from './symbols';
import styles from './SymbolDialog.module.css';

const ROW = 28;
const ROWS_SHOWN = 7;
/** Rows drawn past each edge, so a quick scroll doesn't show blank rows. */
const OVERSCAN = 3;
const ROW_COUNT = Math.ceil(SYMBOLS.length / COLUMNS);

const INDEX = new Map(SYMBOLS.map((code, index) => [code, index]));

/**
 * The Symbol dialog's grid of characters: sixteen to a row, scrolling
 * through every subset, with only the rows in sight drawn.
 */
export function SymbolGrid({
  font,
  selected,
  jump,
  onSelect,
  onInsert,
  onTop,
}: {
  /** The face the characters are drawn in; the document's when undefined. */
  font: string | undefined;
  selected: number | null;
  /** Changes when the selected character's row should scroll to the top. */
  jump: number;
  onSelect: (code: number) => void;
  onInsert: (code: number) => void;
  /** The first character of the top row in sight, as scrolling changes it. */
  onTop: (code: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState(0);
  const index = selected === null ? -1 : (INDEX.get(selected) ?? -1);

  // The selected character's row comes into sight, at the top after a jump.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || index < 0) return;
    const top = Math.floor(index / COLUMNS) * ROW;
    el.scrollTop = Math.max(0, top);
  }, [jump]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const el = box.current;
    if (!el || index < 0) return;
    const top = Math.floor(index / COLUMNS) * ROW;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (top + ROW > el.scrollTop + el.clientHeight) el.scrollTop = top + ROW - el.clientHeight;
  }, [index]);

  const first = Math.max(0, Math.floor(scroll / ROW) - OVERSCAN);
  const last = Math.min(ROW_COUNT, Math.ceil(scroll / ROW) + ROWS_SHOWN + OVERSCAN);

  const onKeyDown = (event: KeyboardEvent) => {
    const steps: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -COLUMNS,
      ArrowDown: COLUMNS,
      PageUp: -COLUMNS * ROWS_SHOWN,
      PageDown: COLUMNS * ROWS_SHOWN,
    };
    let next: number | undefined;
    if (event.key === 'Home') next = event.ctrlKey ? 0 : index - (index % COLUMNS);
    else if (event.key === 'End')
      next = event.ctrlKey ? SYMBOLS.length - 1 : index - (index % COLUMNS) + COLUMNS - 1;
    else if (steps[event.key] !== undefined) next = Math.max(index, 0) + (steps[event.key] ?? 0);
    if (next === undefined) return;
    event.preventDefault();
    const code = SYMBOLS[Math.min(SYMBOLS.length - 1, Math.max(0, next))];
    if (code !== undefined) onSelect(code);
  };

  return (
    <div
      ref={box}
      className={styles.grid}
      role="grid"
      aria-label="Symbols"
      aria-activedescendant={index >= 0 ? `symbol-${hexCode(SYMBOLS[index] ?? 0)}` : undefined}
      tabIndex={0}
      style={{ height: ROW * ROWS_SHOWN, fontFamily: font ? fontStack(font) : undefined }}
      onKeyDown={onKeyDown}
      onScroll={(event) => {
        const top = event.currentTarget.scrollTop;
        setScroll(top);
        const code = SYMBOLS[Math.floor(top / ROW + 0.5) * COLUMNS];
        if (code !== undefined) onTop(code);
      }}
    >
      <div className={styles.gridRows} style={{ height: ROW_COUNT * ROW }}>
        {Array.from({ length: last - first }, (_, i) => {
          const row = first + i;
          return (
            <div key={row} role="row" className={styles.gridRow} style={{ top: row * ROW }}>
              {SYMBOLS.slice(row * COLUMNS, row * COLUMNS + COLUMNS).map((code) => (
                <div
                  key={code}
                  id={`symbol-${hexCode(code)}`}
                  role="gridcell"
                  className={styles.cell}
                  aria-selected={code === selected}
                  aria-label={`U+${hexCode(code)}`}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    box.current?.focus();
                    onSelect(code);
                  }}
                  onDoubleClick={() => onInsert(code)}
                >
                  {glyph(code)}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
