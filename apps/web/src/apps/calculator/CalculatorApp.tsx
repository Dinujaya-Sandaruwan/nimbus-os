import { History } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { useAppMenus, type MenuBarMenu } from '@/shell/menubar/app-menus';
import { useWindow } from '@/shell/window/WindowContext';
import { useWindowsStore } from '@/stores/windows';

import styles from './Calculator.module.css';
import { INITIAL, press, preview, type CalculatorState, type Key } from './model';

interface Button {
  label: string;
  key: Key;
  kind?: 'operator' | 'function' | 'equals' | 'wide';
  aria?: string;
}

const digit = (value: string): Button => ({ label: value, key: { type: 'digit', value } });
const op = (value: '+' | '−' | '×' | '÷', aria: string): Button => ({
  label: value,
  key: { type: 'operator', value },
  kind: 'operator',
  aria,
});
const fn = (label: string, value: string, aria?: string): Button => ({
  label,
  key: { type: 'text', value },
  kind: 'function',
  aria,
});

const BASIC: Button[] = [
  { label: 'AC', key: { type: 'clear' }, kind: 'function', aria: 'Clear' },
  { label: '±', key: { type: 'negate' }, kind: 'function', aria: 'Change sign' },
  { label: '%', key: { type: 'percent' }, kind: 'function', aria: 'Percent' },
  op('÷', 'Divide'),
  digit('7'),
  digit('8'),
  digit('9'),
  op('×', 'Multiply'),
  digit('4'),
  digit('5'),
  digit('6'),
  op('−', 'Subtract'),
  digit('1'),
  digit('2'),
  digit('3'),
  op('+', 'Add'),
  { ...digit('0'), kind: 'wide' },
  { label: '.', key: { type: 'digit', value: '.' }, aria: 'Decimal point' },
  { label: '=', key: { type: 'equals' }, kind: 'equals', aria: 'Equals' },
];

const SCIENTIFIC: Button[] = [
  fn('(', '(', 'Open bracket'),
  fn(')', ')', 'Close bracket'),
  fn('x²', '^2', 'Square'),
  fn('x³', '^3', 'Cube'),
  { label: 'xʸ', key: { type: 'operator', value: '^' }, kind: 'function', aria: 'Power' },
  fn('√x', 'sqrt(', 'Square root'),
  fn('∛x', 'cbrt(', 'Cube root'),
  fn('1/x', '^(−1)', 'Reciprocal'),
  fn('x!', '!', 'Factorial'),
  fn('eˣ', 'exp(', 'Exponential'),
  fn('sin', 'sin('),
  fn('cos', 'cos('),
  fn('tan', 'tan('),
  fn('ln', 'ln(', 'Natural logarithm'),
  fn('log', 'log(', 'Logarithm'),
  fn('sin⁻¹', 'asin(', 'Arcsine'),
  fn('cos⁻¹', 'acos(', 'Arccosine'),
  fn('tan⁻¹', 'atan(', 'Arctangent'),
  fn('π', 'π', 'Pi'),
  fn('e', 'e', 'Euler’s number'),
];

const BASIC_WIDTH = 260;
const SCIENTIFIC_WIDTH = 620;
const HEIGHT = 420;

/** Keyboard input mapped to calculator keys. */
function keyFor(event: KeyboardEvent): Key | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const k = event.key;
  if (/^[0-9.]$/.test(k)) return { type: 'digit', value: k };
  if (k === ',') return { type: 'digit', value: '.' };
  if (k === '+') return { type: 'operator', value: '+' };
  if (k === '-') return { type: 'operator', value: '−' };
  if (k === '*' || k === 'x') return { type: 'operator', value: '×' };
  if (k === '/') return { type: 'operator', value: '÷' };
  if (k === '^') return { type: 'operator', value: '^' };
  if (k === '(' || k === ')' || k === '!') return { type: 'text', value: k };
  if (k === '%') return { type: 'percent' };
  if (k === 'Enter' || k === '=') return { type: 'equals' };
  if (k === 'Backspace') return { type: 'backspace' };
  if (k === 'Escape' || k === 'Delete') return { type: 'clear' };
  return null;
}

export default function CalculatorApp(_props: AppProps) {
  const window = useWindow();
  const [state, setState] = useState<CalculatorState>(INITIAL);
  const [scientific, setScientific] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  const send = (key: Key) => setState((s) => press(s, key));
  const live = preview(state);
  const shown = state.error ?? state.result ?? live ?? (state.expression ? '' : '0');
  const clearLabel = state.expression || state.result !== null ? 'C' : 'AC';

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!window.focused || (event.target as HTMLElement).closest('input, textarea')) return;
      const key = keyFor(event);
      if (!key) return;
      event.preventDefault();
      setFlash(event.key);
      setState((s) => press(s, key));
    };
    globalThis.addEventListener('keydown', onKey);
    return () => globalThis.removeEventListener('keydown', onKey);
  }, [window.focused]);

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), 120);
    return () => clearTimeout(timer);
  }, [flash]);

  // The window grows to make room for the scientific keys.
  const toggleScientific = () => {
    const next = !scientific;
    setScientific(next);
    const windows = useWindowsStore.getState();
    const entry = windows.windows[window.id];
    if (entry) {
      windows.setBounds(window.id, {
        ...entry.bounds,
        width: next ? SCIENTIFIC_WIDTH : BASIC_WIDTH,
        height: HEIGHT,
      });
    }
  };

  const copy = () => {
    const text = (state.result ?? live ?? state.expression).replace(/,/g, '');
    if (text) void navigator.clipboard.writeText(text).catch(() => undefined);
  };

  const paste = async () => {
    const text = await navigator.clipboard.readText().catch(() => '');
    const clean = text
      .replace(/[^0-9.+\-*/()^%]/g, '')
      .replace(/-/g, '−')
      .replace(/\*/g, '×')
      .replace(/\//g, '÷');
    if (clean) setState((s) => press(s, { type: 'text', value: clean }));
  };

  const menus = useMemo<MenuBarMenu[]>(
    () => [
      {
        label: 'Edit',
        replace: true,
        entries: [
          { label: 'Copy', shortcut: '⌥C', onSelect: copy },
          { label: 'Paste', shortcut: '⌥V', onSelect: () => void paste() },
          { type: 'separator' },
          { label: 'Clear', shortcut: 'Esc', onSelect: () => send({ type: 'clear' }) },
        ],
      },
      {
        label: 'View',
        entries: [
          {
            label: 'Basic',
            checked: !scientific,
            onSelect: () => scientific && toggleScientific(),
          },
          {
            label: 'Scientific',
            checked: scientific,
            onSelect: () => !scientific && toggleScientific(),
          },
          { type: 'separator' },
          {
            label: 'Show History',
            checked: showHistory,
            onSelect: () => setShowHistory((v) => !v),
          },
          { type: 'separator' },
          { label: 'Degrees', checked: state.degrees, onSelect: () => send({ type: 'angle' }) },
        ],
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scientific, showHistory, state.degrees, state.result, state.expression],
  );
  useAppMenus(window.id, menus);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!window.focused || !event.altKey) return;
      if (event.code === 'KeyC') {
        event.preventDefault();
        copy();
      } else if (event.code === 'KeyV') {
        event.preventDefault();
        void paste();
      }
    };
    globalThis.addEventListener('keydown', onKey);
    return () => globalThis.removeEventListener('keydown', onKey);
  });

  const renderButton = (button: Button) => {
    const label = button.key.type === 'clear' ? clearLabel : button.label;
    const active =
      flash !== null &&
      (flash === button.label ||
        (flash === '*' && button.label === '×') ||
        (flash === '/' && button.label === '÷') ||
        (flash === '-' && button.label === '−') ||
        (flash === 'Enter' && button.label === '='));
    return (
      <button
        key={button.label}
        type="button"
        className={styles.key}
        data-kind={button.kind}
        data-active={active || undefined}
        aria-label={
          button.key.type === 'clear' ? (clearLabel === 'C' ? 'Clear' : 'All Clear') : button.aria
        }
        onClick={() => send(button.key)}
      >
        {label}
      </button>
    );
  };

  return (
    <div className={styles.calculator}>
      <div
        className={styles.display}
        onPointerDown={(event) => window.startDrag(event)}
        onDoubleClick={() => setShowHistory((v) => !v)}
      >
        <div className={styles.topRow}>
          {scientific && (
            <button
              type="button"
              className={styles.angle}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => send({ type: 'angle' })}
            >
              {state.degrees ? 'Deg' : 'Rad'}
            </button>
          )}
          <button
            type="button"
            className={styles.historyButton}
            aria-label="History"
            aria-pressed={showHistory}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => setShowHistory((v) => !v)}
          >
            <History size={14} />
          </button>
        </div>
        <div className={styles.expression} aria-label="Expression">
          {state.expression || ' '}
        </div>
        <output
          className={styles.value}
          aria-live="polite"
          data-preview={(state.result === null && live !== null && !state.error) || undefined}
          style={{
            fontSize: shown.length > 12 ? Math.max(20, 44 - (shown.length - 12) * 2) : undefined,
          }}
        >
          {shown || ' '}
        </output>
      </div>
      <div className={styles.body} data-scientific={scientific || undefined}>
        {scientific && <div className={styles.scientific}>{SCIENTIFIC.map(renderButton)}</div>}
        <div className={styles.basic}>{BASIC.map(renderButton)}</div>
        {showHistory && (
          <aside className={styles.history} aria-label="History">
            {state.history.length === 0 ? (
              <p>No calculations yet.</p>
            ) : (
              state.history.map((entry, index) => (
                <button
                  key={`${index}-${entry.expression}`}
                  type="button"
                  onClick={() => send({ type: 'recall', expression: entry.expression })}
                >
                  <span>{entry.expression}</span>
                  <strong>= {entry.result}</strong>
                </button>
              ))
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
