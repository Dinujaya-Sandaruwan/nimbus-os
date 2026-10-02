import { Palette } from 'lucide-react';
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';

import {
  colorLabel,
  HIGHLIGHTS,
  highlightLabel,
  normalizeHex,
  paletteShades,
  resolveColor,
  STANDARD_COLORS,
  THEME_SLOTS,
  themeColor,
} from '@/components/office/color';

import type { Theme } from '../model/types';

import styles from './ColorPalette.module.css';

const COLUMNS = 10;

/** Colours chosen with More Colors, newest first, shared by every palette. */
let recent: string[] = [];

interface Props {
  theme: Theme;
  /** The colour in use, outlined in the grid. */
  value?: string;
  /**
   * The row above the grid that takes the colour away: "Automatic" for
   * text, "No Color" for fills. `swatch` is how it draws, or a struck-out
   * box when left out.
   */
  none?: { label: string; value: string; swatch?: string };
  onPick: (color: string) => void;
}

function Swatch({
  color,
  hex,
  label,
  selected,
  onPick,
}: {
  color: string;
  hex: string;
  label: string;
  selected: boolean;
  onPick: (color: string) => void;
}) {
  return (
    <button
      type="button"
      className={styles.swatch}
      style={{ background: hex }}
      title={label}
      aria-label={label}
      aria-pressed={selected}
      data-swatch=""
      onClick={() => onPick(color)}
    />
  );
}

/** Moves focus around the grids with the arrow keys, ten swatches a row. */
function onGridKey(event: KeyboardEvent<HTMLDivElement>) {
  const steps: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -COLUMNS,
    ArrowDown: COLUMNS,
  };
  const step = steps[event.key];
  if (step === undefined) return;
  const swatches = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[data-swatch]'));
  const index = swatches.indexOf(document.activeElement as HTMLElement);
  if (index < 0) return;
  event.preventDefault();
  swatches[Math.min(swatches.length - 1, Math.max(0, index + step))]?.focus();
}

/** A colour button's icon with the colour it applies in a bar beneath. */
export function ColorIcon({ icon, color }: { icon: ReactNode; color: string }) {
  return (
    <span className={styles.colorIcon}>
      {icon}
      <span className={styles.colorBar} style={{ background: color }} />
    </span>
  );
}

/** The text highlighter's fifteen colours, five to a row, and No Color. */
export function HighlightPalette({
  value,
  onPick,
}: {
  value?: string;
  onPick: (color: string | null) => void;
}) {
  const chosen = value && normalizeHex(value);
  return (
    <div className={styles.palette} style={{ width: 'auto' }}>
      <div className={styles.highlights} role="group" aria-label="Highlight colors">
        {Object.entries(HIGHLIGHTS).map(([name, hex]) => (
          <Swatch
            key={name}
            color={hex}
            hex={hex}
            label={highlightLabel(name)}
            selected={chosen === hex}
            onPick={onPick}
          />
        ))}
      </div>
      <button type="button" className={styles.row} onClick={() => onPick(null)}>
        <span className={`${styles.swatch} ${styles.none}`} />
        No Color
      </button>
    </div>
  );
}

/**
 * Word's colour picker: the theme's colours with their lighter and darker
 * shades, the standard colours, recent custom colours and More Colors.
 */
export function ColorPalette({ theme, value, none, onPick }: Props) {
  const picker = useRef<HTMLInputElement>(null);
  const current = value ? resolveColor(value, theme) : null;
  // Stored hex comes as `FF0000` from Word files and `#ff0000` from here.
  const chosen = value && (normalizeHex(value) ?? value);

  // React's onChange fires while the system picker is still being dragged;
  // `change` fires once, when a colour is chosen.
  useEffect(() => {
    const input = picker.current;
    if (!input) return;
    const onChange = () => {
      recent = [input.value, ...recent.filter((color) => color !== input.value)].slice(0, COLUMNS);
      onPick(input.value);
    };
    input.addEventListener('change', onChange);
    return () => input.removeEventListener('change', onChange);
  }, [onPick]);

  const swatch = (color: string) => (
    <Swatch
      key={color}
      color={color}
      hex={resolveColor(color, theme) ?? '#000000'}
      label={colorLabel(color)}
      selected={chosen === (normalizeHex(color) ?? color)}
      onPick={onPick}
    />
  );

  const shades = THEME_SLOTS.map((slot) => paletteShades(slot, theme));

  return (
    <div className={styles.palette} onKeyDown={onGridKey}>
      {none && (
        <button type="button" className={styles.row} onClick={() => onPick(none.value)}>
          <span
            className={`${styles.swatch} ${none.swatch ? '' : styles.none}`}
            style={none.swatch ? { background: none.swatch } : undefined}
          />
          {none.label}
        </button>
      )}
      <div className={styles.title}>Theme Colors</div>
      <div className={styles.grid} role="group" aria-label="Theme Colors">
        {THEME_SLOTS.map((slot) => swatch(slot))}
      </div>
      <div className={`${styles.grid} ${styles.shades}`} role="group" aria-label="Theme shades">
        {[0, 1, 2, 3, 4].flatMap((row) =>
          THEME_SLOTS.map((slot, column) => swatch(themeColor(slot, shades[column]?.[row] ?? 0))),
        )}
      </div>
      <div className={styles.title}>Standard Colors</div>
      <div className={styles.grid} role="group" aria-label="Standard Colors">
        {STANDARD_COLORS.map(([hex]) => swatch(hex))}
      </div>
      {recent.length > 0 && (
        <>
          <div className={styles.title}>Recent Colors</div>
          <div className={styles.grid} role="group" aria-label="Recent Colors">
            {recent.map((hex) => swatch(hex))}
          </div>
        </>
      )}
      <div className={styles.separator} />
      <button
        type="button"
        className={styles.row}
        onClick={() => {
          const input = picker.current;
          if (!input) return;
          try {
            input.showPicker();
          } catch {
            input.click();
          }
        }}
      >
        <Palette size={16} />
        More Colors…
      </button>
      <input
        ref={picker}
        type="color"
        className={styles.picker}
        tabIndex={-1}
        aria-hidden
        defaultValue={current ?? '#000000'}
      />
    </div>
  );
}
