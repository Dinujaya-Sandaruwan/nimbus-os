import { useState, type ReactNode } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Section, Select } from '@/components/office/DialogFields';
import { SpinField } from '@/components/office/SpinField';

import { activeEditor, useWriter } from '../../shared/editor/store';
import { FONTS } from '../../shared/model/fonts';
import { defaultUnit, formatLength, parseLength } from '../../shared/model/units';

import { currentDropCap, DEFAULT_DROP_CAP, MAX_DISTANCE, MAX_LINES, setDropCap } from './dropCap';
import styles from './DropCapDialog.module.css';

export const DROP_CAP_DIALOG = 'drop-cap';

type Position = 'none' | 'drop' | 'margin';

/** The Font box's first choice: the letter keeps the text's font. */
const TEXT_FONT = '';

/** Word's pictures of each position: a large letter beside lines of text. */
function Picture({ position }: { position: Position }) {
  const letterX = position === 'margin' ? 4 : 10;
  const textX = position === 'none' ? 10 : 24;
  const lines = [10, 18, 26, 34, 42];
  return (
    <svg viewBox="0 0 64 52" width={64} height={52} aria-hidden>
      {position === 'margin' && <line x1="20" y1="4" x2="20" y2="48" className={styles.margin} />}
      {lines.map((y, index) => (
        <line
          key={y}
          x1={index < 3 && position !== 'none' ? textX : 10}
          y1={y}
          x2={58}
          y2={y}
          className={styles.text}
        />
      ))}
      <text
        x={position === 'none' ? 10 : letterX}
        y={position === 'none' ? 14 : 30}
        className={styles.letter}
        fontSize={position === 'none' ? 10 : 26}
      >
        W
      </text>
    </svg>
  );
}

const POSITIONS: readonly (readonly [Position, string])[] = [
  ['none', 'None'],
  ['drop', 'Dropped'],
  ['margin', 'In margin'],
];

/** Insert ▸ Drop Cap ▸ Drop Cap Options: where the letter stands, its font, lines and gap. */
export function DropCapDialog({ onClose }: { onClose: () => void }) {
  const run = useWriter((state) => state.run);
  const current = useWriter((state) => currentDropCap(activeEditor(state)));
  const start = current ?? DEFAULT_DROP_CAP;
  const [position, setPosition] = useState<Position>(current?.mode ?? 'none');
  const [font, setFont] = useState(start.font ?? TEXT_FONT);
  const [lines, setLines] = useState(start.lines);
  const [distance, setDistance] = useState(start.distance);
  const [unit] = useState(() => defaultUnit());
  const off = position === 'none';

  const ok = () => {
    onClose();
    run(
      setDropCap(
        position === 'none' ? null : { mode: position, lines, distance, ...(font ? { font } : {}) },
      ),
    );
  };

  const tile = (value: Position, label: string): ReactNode => (
    <button
      key={value}
      type="button"
      className={styles.tile}
      aria-pressed={position === value}
      onClick={() => setPosition(value)}
      onDoubleClick={ok}
    >
      <Picture position={value} />
      {label}
    </button>
  );

  return (
    <Dialog title="Drop Cap" width={340} onOk={ok} onCancel={onClose}>
      <Section title="Position">
        <div className={styles.tiles} role="group" aria-label="Position">
          {POSITIONS.map(([value, label]) => tile(value, label))}
        </div>
      </Section>
      <Section title="Options">
        <Select
          label="Font:"
          value={font}
          disabled={off}
          options={[
            [TEXT_FONT, '(same as text)'],
            ...FONTS.map(({ name }) => [name, name] as const),
          ]}
          onChange={setFont}
        />
        <div className={styles.pair}>
          <SpinField
            label="Lines to drop:"
            value={lines}
            format={String}
            parse={(text) => (/^\s*\d+\s*$/.test(text) ? Number(text) : null)}
            step={1}
            min={1}
            max={MAX_LINES}
            disabled={off}
            onChange={setLines}
          />
          <SpinField
            label="Distance from text:"
            value={distance}
            format={(pt) => formatLength(pt, unit)}
            parse={(text) => parseLength(text, unit)}
            step={unit === 'in' ? 7.2 : 72 / 2.54 / 10}
            min={0}
            max={MAX_DISTANCE}
            disabled={off}
            onChange={setDistance}
          />
        </div>
      </Section>
    </Dialog>
  );
}
