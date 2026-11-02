import { ChevronDown, ChevronUp } from 'lucide-react';
import { useRef, useState } from 'react';

import { Popover } from '@/components/office/Popover';

import styles from './EquationTab.module.css';
import { typeInEquation } from './equationView';
import { SYMBOL_SETS, typed, type MathSymbol } from './mathSymbols';

/** Symbols a row of the ribbon's gallery shows, three rows at a time. */
const COLUMNS = 9;
const ROWS = 3;

function SymbolButton({ symbol, onPick }: { symbol: MathSymbol; onPick?: () => void }) {
  return (
    <button
      type="button"
      className={styles.symbol}
      title={symbol.latex}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        onPick?.();
        typeInEquation(typed(symbol.latex));
      }}
    >
      {symbol.char}
    </button>
  );
}

/**
 * Equation ▸ Symbols: a set of math symbols three rows at a time, and
 * every set under More, each typed into the equation as its LaTeX.
 */
export function SymbolGallery() {
  const root = useRef<HTMLDivElement>(null);
  const [setName, setSetName] = useState(SYMBOL_SETS[0]?.name ?? '');
  const [row, setRow] = useState(0);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const current = SYMBOL_SETS.find((set) => set.name === setName) ?? SYMBOL_SETS[0];
  const symbols = current?.symbols ?? [];
  const last = Math.max(0, Math.ceil(symbols.length / COLUMNS) - ROWS);
  const top = Math.min(row, last);
  const shown = symbols.slice(top * COLUMNS, (top + ROWS) * COLUMNS);

  return (
    <div ref={root} className={styles.gallery}>
      <div className={styles.strip} role="group" aria-label="Symbols">
        {shown.map((symbol) => (
          <SymbolButton key={symbol.latex} symbol={symbol} />
        ))}
      </div>
      <div className={styles.scroll}>
        <button
          type="button"
          aria-label="Row Up"
          title="Row Up"
          disabled={top === 0}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setRow(top - 1)}
        >
          <ChevronUp size={10} />
        </button>
        <button
          type="button"
          aria-label="Row Down"
          title="Row Down"
          disabled={top >= last}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setRow(top + 1)}
        >
          <ChevronDown size={10} />
        </button>
        <button
          type="button"
          className={styles.more}
          aria-label="More"
          aria-haspopup="dialog"
          aria-expanded={anchor !== null}
          title="More"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setAnchor((was) => (was ? null : root.current))}
        >
          <ChevronDown size={10} />
        </button>
      </div>
      {anchor && (
        <Popover anchor={anchor} onClose={() => setAnchor(null)} label="Symbols">
          <div className={styles.symbolPanel}>
            <label className={styles.setPicker}>
              <span>Symbol set</span>
              <select
                value={setName}
                onMouseDown={(event) => event.stopPropagation()}
                onChange={(event) => {
                  setSetName(event.target.value);
                  setRow(0);
                }}
              >
                {SYMBOL_SETS.map((set) => (
                  <option key={set.name}>{set.name}</option>
                ))}
              </select>
            </label>
            <div className={styles.symbolGrid}>
              {symbols.map((symbol) => (
                <SymbolButton key={symbol.latex} symbol={symbol} onPick={() => setAnchor(null)} />
              ))}
            </div>
          </div>
        </Popover>
      )}
    </div>
  );
}
