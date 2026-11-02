/**
 * The value fields of Effect Controls and Essential Graphics, one per kind
 * of setting. Numbers scrub: drag left or right to change them (Shift for
 * bigger steps, Ctrl for finer ones), or click to type one.
 */
import { useRef, useState } from 'react';

import type { ParamDef } from '../effects/types';
import type { ParamValue } from '../model/types';
import styles from './ValueControl.module.css';
import { clampValue, decimals, scrubStep } from './scrub';

interface NumberProps {
  value: number;
  def: Pick<ParamDef, 'min' | 'max' | 'step' | 'hardMin' | 'hardMax' | 'unit'>;
  label: string;
  disabled?: boolean;
  /** Called as a drag starts; its result takes each value of the drag. */
  onScrub: () => (value: number) => void;
  onSet: (value: number) => void;
}

export function ScrubNumber({ value, def, label, disabled, onScrub, onSet }: NumberProps) {
  const [typing, setTyping] = useState(false);
  const drag = useRef<{
    x: number;
    from: number;
    moved: boolean;
    set: (value: number) => void;
  } | null>(null);
  const places = decimals(def.step);
  const shown = value.toFixed(places);
  const round = (v: number) => Number(v.toFixed(places));

  if (typing) {
    return (
      <input
        className={styles.numberInput}
        aria-label={label}
        defaultValue={shown}
        autoFocus
        onFocus={(event) => {
          event.currentTarget.select();
        }}
        onBlur={(event) => {
          const typed = Number(event.currentTarget.value);
          if (event.currentTarget.value.trim() && Number.isFinite(typed)) {
            onSet(clampValue(def, round(typed)));
          }
          setTyping(false);
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'Escape') {
            event.currentTarget.value = shown;
            event.currentTarget.blur();
          }
        }}
      />
    );
  }

  return (
    <span
      className={styles.number}
      role="spinbutton"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuenow={round(value)}
      aria-disabled={disabled || undefined}
      onPointerDown={(event) => {
        if (disabled || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, from: value, moved: false, set: () => undefined };
      }}
      onPointerMove={(event) => {
        const current = drag.current;
        if (!current) return;
        const dx = event.clientX - current.x;
        if (!current.moved && Math.abs(dx) < 3) return;
        if (!current.moved) current.set = onScrub();
        current.moved = true;
        const speed = event.shiftKey ? 10 : event.ctrlKey ? 0.1 : 1;
        current.set(clampValue(def, round(current.from + dx * scrubStep(def) * speed)));
      }}
      onPointerUp={() => {
        const current = drag.current;
        drag.current = null;
        if (current && !current.moved) setTyping(true);
      }}
      onKeyDown={(event) => {
        if (disabled) return;
        if (event.key === 'Enter') setTyping(true);
        const by = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
        if (!by) return;
        event.preventDefault();
        event.stopPropagation();
        const step = (def.step ?? 1) * (event.shiftKey ? 10 : 1);
        onSet(clampValue(def, round(value + by * step)));
      }}
    >
      {shown}
      {def.unit && <span className={styles.unit}>{def.unit}</span>}
    </span>
  );
}

interface ValueProps {
  def: ParamDef;
  value: ParamValue;
  disabled?: boolean;
  /** Called as a drag starts; its result takes each value of the drag. */
  onScrub: () => (value: ParamValue) => void;
  onSet: (value: ParamValue) => void;
}

function toHex(value: ParamValue): string {
  const rgb = typeof value === 'object' ? value : [0, 0, 0];
  const byte = (v: number | undefined) =>
    Math.round(Math.min(1, Math.max(0, v ?? 0)) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${byte(rgb[0])}${byte(rgb[1])}${byte(rgb[2])}`;
}

function fromHex(hex: string): number[] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
}

/** The field for one setting, chosen by its kind. */
export function ValueControl({ def, value, disabled, onScrub, onSet }: ValueProps) {
  const colorDrag = useRef<((value: ParamValue) => void) | null>(null);
  switch (def.kind) {
    case 'number':
    case 'angle':
      return (
        <ScrubNumber
          value={typeof value === 'number' ? value : 0}
          def={def.kind === 'angle' ? { unit: '°', step: 0.1, ...def } : def}
          label={def.name}
          disabled={disabled}
          onScrub={onScrub}
          onSet={onSet}
        />
      );
    case 'point': {
      const [x = 0, y = 0] = typeof value === 'object' ? value : [];
      const axis = { step: 0.1, ...def, unit: undefined };
      return (
        <span className={styles.point}>
          <ScrubNumber
            value={x}
            def={axis}
            label={`${def.name} X`}
            disabled={disabled}
            onScrub={() => {
              const set = onScrub();
              return (v) => {
                set([v, y]);
              };
            }}
            onSet={(v) => {
              onSet([v, y]);
            }}
          />
          <ScrubNumber
            value={y}
            def={axis}
            label={`${def.name} Y`}
            disabled={disabled}
            onScrub={() => {
              const set = onScrub();
              return (v) => {
                set([x, v]);
              };
            }}
            onSet={(v) => {
              onSet([x, v]);
            }}
          />
        </span>
      );
    }
    case 'boolean':
      return (
        <input
          type="checkbox"
          className={styles.check}
          aria-label={def.name}
          checked={value === true}
          disabled={disabled}
          onChange={(event) => {
            onSet(event.target.checked);
          }}
        />
      );
    case 'choice':
      return (
        <select
          className={styles.select}
          aria-label={def.name}
          value={typeof value === 'string' ? value : ''}
          disabled={disabled}
          onChange={(event) => {
            onSet(event.target.value);
          }}
        >
          {def.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    case 'color':
      return (
        <input
          type="color"
          className={styles.color}
          aria-label={def.name}
          value={toHex(value)}
          disabled={disabled}
          onFocus={() => {
            colorDrag.current = null;
          }}
          onChange={(event) => {
            colorDrag.current ??= onScrub();
            colorDrag.current(fromHex(event.target.value));
          }}
          onBlur={() => {
            colorDrag.current = null;
          }}
        />
      );
    case 'text':
      return (
        <input
          key={String(value)}
          className={styles.text}
          aria-label={def.name}
          defaultValue={typeof value === 'string' ? value : ''}
          disabled={disabled}
          onBlur={(event) => {
            if (event.currentTarget.value !== value) onSet(event.currentTarget.value);
          }}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
        />
      );
    case 'curve':
      // Curves are drawn in their own panel, e.g. Lumetri Color's.
      return null;
  }
}
