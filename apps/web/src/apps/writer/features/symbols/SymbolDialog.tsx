import { useId, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import dialog from '@/components/office/Dialog.module.css';
import { Field, Select } from '@/components/office/DialogFields';
import { keyLabel } from '@/components/office/keys';

import { useWriter } from '../../shared/editor/store';
import { FONTS, fontStack } from '../../shared/model/fonts';

import { useRecentSymbols } from './recent';
import styles from './SymbolDialog.module.css';
import { SymbolGrid } from './SymbolGrid';
import {
  COLUMNS,
  glyph,
  hexCode,
  insertSymbol,
  parseCode,
  SPECIAL_CHARACTERS,
  subsetOf,
  SUBSETS,
  SYMBOLS,
} from './symbols';

export const SYMBOL_DIALOG = 'symbol';

/** The Font box's first choice: the formatting at the cursor. */
const NORMAL = 'normal';

const TABS = [
  { id: 'symbols', label: 'Symbols' },
  { id: 'special', label: 'Special Characters' },
] as const;

type Tab = (typeof TABS)[number]['id'];

/**
 * Insert ▸ Symbol ▸ More Symbols: any character by subset or code, in
 * the document's font or another, or one of Word's special characters.
 * It stays open to insert more, as Word's does.
 */
export function SymbolDialog({ onClose }: { onClose: () => void }) {
  const id = useId();
  const run = useWriter((state) => state.run);
  const recent = useRecentSymbols((state) => state.symbols);
  const used = useRecentSymbols((state) => state.used);
  const [tab, setTab] = useState<Tab>('symbols');
  const [font, setFont] = useState(NORMAL);
  const [selected, setSelected] = useState<number | null>(() => recent[0]?.codePointAt(0) ?? null);
  const [top, setTop] = useState<number | null>(null);
  const [jump, setJump] = useState(0);
  // The Character code box as typed; null shows the selected character's code.
  const [typed, setTyped] = useState<string | null>(null);
  const [special, setSpecial] = useState(0);
  const [inserted, setInserted] = useState(false);

  const face = font === NORMAL ? undefined : font;
  const subset = subsetOf(top ?? selected ?? 0x20) ?? SUBSETS[0];

  const select = (code: number) => {
    setSelected(code);
    setTyped(null);
  };

  const insert = (code = selected) => {
    if (tab === 'special') {
      const char = SPECIAL_CHARACTERS[special]?.char;
      if (char) run(insertSymbol(char), false);
    } else if (code !== null) {
      const char = String.fromCodePoint(code);
      run(insertSymbol(char, face), false);
      used(char);
    }
    setInserted(true);
  };

  return (
    <Dialog
      title="Symbol"
      width={560}
      tabs={TABS}
      tab={tab}
      onTab={(next) => setTab(next as Tab)}
      onOk={() => insert()}
      onCancel={onClose}
      buttons={
        <>
          <DialogButton primary onClick={() => insert()}>
            Insert
          </DialogButton>
          <DialogButton onClick={onClose}>{inserted ? 'Close' : 'Cancel'}</DialogButton>
        </>
      }
    >
      {tab === 'symbols' ? (
        <>
          <div className={styles.row}>
            <Select
              label="Font:"
              value={font}
              options={[
                [NORMAL, '(normal text)'],
                ...FONTS.map(({ name }) => [name, name] as const),
              ]}
              onChange={setFont}
            />
            <Select
              label="Subset:"
              value={subset?.name ?? ''}
              options={SUBSETS.map(({ name }) => [name, name])}
              onChange={(name) => {
                const from = SUBSETS.find((item) => item.name === name)?.from ?? 0;
                const code = SYMBOLS.find((item) => item >= from);
                if (code === undefined) return;
                select(code);
                setTop(code);
                setJump((n) => n + 1);
              }}
            />
          </div>
          <SymbolGrid
            font={face}
            selected={selected}
            jump={jump}
            onSelect={select}
            onInsert={(code) => {
              select(code);
              insert(code);
            }}
            onTop={setTop}
          />
          <Field label="Recently used symbols:">
            <div
              className={styles.recent}
              role="listbox"
              aria-label="Recently used symbols"
              style={{ fontFamily: face ? fontStack(face) : undefined }}
            >
              {recent.slice(0, COLUMNS).map((char) => {
                const code = char.codePointAt(0) ?? 0;
                return (
                  <div
                    key={char}
                    role="option"
                    className={styles.cell}
                    aria-selected={code === selected}
                    aria-label={`U+${hexCode(code)}`}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      select(code);
                      setJump((n) => n + 1);
                    }}
                    onDoubleClick={() => insert(code)}
                  >
                    {glyph(code)}
                  </div>
                );
              })}
            </div>
          </Field>
          <div className={styles.row}>
            <div className={styles.name}>
              {selected === null
                ? ''
                : `U+${hexCode(selected)} · ${subsetOf(selected)?.name ?? 'Unicode'}`}
            </div>
            <Field label="Character code:" htmlFor={`${id}-code`}>
              <input
                id={`${id}-code`}
                className={`${dialog.input} ${styles.code}`}
                value={typed ?? (selected === null ? '' : hexCode(selected))}
                spellCheck={false}
                onChange={(event) => {
                  setTyped(event.target.value);
                  const code = parseCode(event.target.value);
                  if (code === null) return;
                  setSelected(code);
                  setJump((n) => n + 1);
                }}
              />
            </Field>
            <div className={styles.from}>from: Unicode (hex)</div>
          </div>
        </>
      ) : (
        <div
          className={styles.special}
          role="listbox"
          aria-label="Special characters"
          tabIndex={0}
          onKeyDown={(event) => {
            const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
            if (!step) return;
            event.preventDefault();
            setSpecial((index) =>
              Math.min(SPECIAL_CHARACTERS.length - 1, Math.max(0, index + step)),
            );
          }}
        >
          <div className={styles.specialHead} aria-hidden>
            <span>Character</span>
            <span>Shortcut key:</span>
          </div>
          {SPECIAL_CHARACTERS.map((item, index) => (
            <div
              key={item.label}
              role="option"
              className={styles.specialRow}
              aria-selected={index === special}
              onClick={() => setSpecial(index)}
              onDoubleClick={() => {
                setSpecial(index);
                run(insertSymbol(item.char), false);
                setInserted(true);
              }}
            >
              <span className={styles.specialGlyph}>{item.char.trim() ? item.char : ''}</span>
              <span>{item.label}</span>
              <span>{item.keys ? keyLabel(item.keys) : ''}</span>
            </div>
          ))}
        </div>
      )}
    </Dialog>
  );
}
