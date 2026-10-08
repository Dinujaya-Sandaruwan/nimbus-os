import { useState, type MouseEvent, type ReactNode } from 'react';

import { ColorField, Field, Section } from '@/components/office/DialogFields';
import { OFFICE_THEME } from '@/components/office/theme';

import type { BorderEdge, BorderStyle } from '../../../shared/model/styles';
import { borderLine } from '../../../shared/render/cellCss';
import { fromOfficeColor } from '../../../shared/render/officeColor';

import { edgeAt, edgeLines, H, LINE_STYLES, PAD, W } from './borderPreview';
import styles from './FormatCells.module.css';
import {
  EDGE_KEYS,
  type BorderDraft,
  type EdgeKey,
  type EdgeState,
  type FormatSelection,
} from './formatCells';

const AUTOMATIC = { label: 'Automatic', value: 'auto', swatch: '#000000' };

/** A border line drawn from (x1, y1) to (x2, y2) as the cell would draw it. */
export function EdgeLine({
  edge,
  x1,
  y1,
  x2,
  y2,
  muted,
}: {
  edge: BorderEdge;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  muted?: boolean;
}) {
  const line = borderLine(edge, 1);
  const color = muted ? '#a0a0a0' : line.color;
  if (line.style === 'double') {
    // Two hairlines a pixel apart either side of the line.
    const dx = y1 === y2 ? 0 : 1;
    const dy = y1 === y2 ? 1 : 0;
    return (
      <g stroke={color} strokeWidth={1}>
        <line x1={x1 - dx} y1={y1 - dy} x2={x2 - dx} y2={y2 - dy} />
        <line x1={x1 + dx} y1={y1 + dy} x2={x2 + dx} y2={y2 + dy} />
      </g>
    );
  }
  return (
    <line
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      stroke={color}
      strokeWidth={line.width}
      strokeDasharray={line.dash?.join(' ')}
    />
  );
}

/** A button standing for one edge: a dotted box with that edge drawn in. */
function EdgeIcon({ edge }: { edge: EdgeKey | 'none' | 'outline' | 'inside' }) {
  const lines: Record<string, string> = {
    top: 'M3 3H21',
    bottom: 'M3 21H21',
    left: 'M3 3V21',
    right: 'M21 3V21',
    insideH: 'M3 12H21',
    insideV: 'M12 3V21',
    diagonalUp: 'M3 21L21 3',
    diagonalDown: 'M3 3L21 21',
    none: '',
    outline: 'M3 3H21V21H3Z',
    inside: 'M3 12H21M12 3V21',
  };
  return (
    <svg width={24} height={24} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M3 3H21V21H3ZM3 12H21M12 3V21"
        stroke="currentColor"
        strokeDasharray="1 2"
        opacity={0.6}
      />
      <path d={lines[edge]} stroke="currentColor" strokeWidth={2} />
    </svg>
  );
}

const EDGE_LABELS: Record<EdgeKey, string> = {
  top: 'Top border',
  bottom: 'Bottom border',
  left: 'Left border',
  right: 'Right border',
  insideH: 'Inside horizontal border',
  insideV: 'Inside vertical border',
  diagonalUp: 'Diagonal up border',
  diagonalDown: 'Diagonal down border',
};

const same = (a: EdgeState, b: BorderEdge) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Format Cells ▸ Border: pick a line style and colour, then put it on
 * edges with the presets, the buttons, or by clicking the preview.
 */
export function BorderTab({
  selection,
  draft,
  onDraft,
}: {
  selection: FormatSelection;
  draft: BorderDraft;
  onDraft: (edges: BorderDraft) => void;
}) {
  const [lineStyle, setLineStyle] = useState<BorderStyle | null>('thin');
  const [color, setColor] = useState<string>('auto');
  const { rows, cols } = selection;
  const pen: BorderEdge | null = lineStyle
    ? { style: lineStyle, color: fromOfficeColor(color) ?? '#000000' }
    : null;
  const state = (key: EdgeKey): EdgeState => {
    const changed = draft[key];
    return changed === undefined ? selection.borders[key] : changed;
  };
  const available = (key: EdgeKey) => (key === 'insideH' ? rows : key === 'insideV' ? cols : true);
  const toggle = (key: EdgeKey) => {
    if (!available(key)) return;
    const current = state(key);
    onDraft({ [key]: pen && !same(current, pen) ? pen : null });
  };
  const lines = edgeLines(rows, cols);

  const edgeButton = (key: EdgeKey) => (
    <button
      key={key}
      type="button"
      className={styles.edgeButton}
      aria-label={EDGE_LABELS[key]}
      aria-pressed={state(key) !== null}
      disabled={!available(key)}
      onClick={() => toggle(key)}
    >
      <EdgeIcon edge={key} />
    </button>
  );

  const preset = (name: 'none' | 'outline' | 'inside', label: string, edges: () => BorderDraft) => (
    <div className={styles.preset}>
      <button
        type="button"
        className={styles.edgeButton}
        aria-label={label}
        disabled={name === 'inside' && !rows && !cols}
        onClick={() => onDraft(edges())}
      >
        <EdgeIcon edge={name} />
      </button>
      {label}
    </div>
  );

  const onPreview = (event: MouseEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = box.width ? ((event.clientX - box.left) * W) / box.width : 0;
    const y = box.height ? ((event.clientY - box.top) * H) / box.height : 0;
    const key = edgeAt(x, y, rows, cols);
    if (key) toggle(key);
  };

  const texts: ReactNode[] = [];
  const xs = cols ? [W / 2 - (W - 2 * PAD) / 4, W / 2 + (W - 2 * PAD) / 4] : [W / 2];
  const ys = rows ? [H / 2 - (H - 2 * PAD) / 4, H / 2 + (H - 2 * PAD) / 4] : [H / 2];
  for (const x of xs)
    for (const y of ys)
      texts.push(
        <text
          key={`${x}-${y}`}
          x={x}
          y={y}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={12}
          fill="#000"
        >
          Text
        </text>,
      );

  return (
    <div className={styles.columns}>
      <div className={`${styles.stack} ${styles.narrow}`}>
        <Section title="Line">
          <Field label="Style:">
            <div className={styles.lineStyles} role="radiogroup" aria-label="Line style">
              {LINE_STYLES.map((each) => (
                <button
                  key={each ?? 'none'}
                  type="button"
                  role="radio"
                  className={styles.lineStyle}
                  aria-checked={each === lineStyle}
                  aria-label={each ?? 'None'}
                  onClick={() => setLineStyle(each)}
                >
                  {each ? (
                    <svg width={52} height={6} aria-hidden>
                      <EdgeLine
                        edge={{ style: each, color: '#000000' }}
                        x1={0}
                        y1={3}
                        x2={52}
                        y2={3}
                      />
                    </svg>
                  ) : (
                    'None'
                  )}
                </button>
              ))}
            </div>
          </Field>
          <ColorField
            label="Color:"
            value={color}
            theme={OFFICE_THEME}
            none={AUTOMATIC}
            onChange={setColor}
          />
        </Section>
      </div>
      <div className={styles.stack}>
        <Section title="Presets">
          <div className={styles.presets}>
            {preset('none', 'None', () => Object.fromEntries(EDGE_KEYS.map((key) => [key, null])))}
            {preset('outline', 'Outline', () => ({ top: pen, bottom: pen, left: pen, right: pen }))}
            {preset('inside', 'Inside', () => ({
              ...(rows ? { insideH: pen } : {}),
              ...(cols ? { insideV: pen } : {}),
            }))}
          </div>
        </Section>
        <Section title="Border">
          <div className={styles.borderBox}>
            <div className={styles.edgeColumn}>
              {edgeButton('top')}
              {edgeButton('insideH')}
              {edgeButton('bottom')}
            </div>
            <svg
              className={styles.borderPreview}
              viewBox={`0 0 ${W} ${H}`}
              role="img"
              aria-label="Border preview"
              onClick={onPreview}
            >
              {/* The corner marks Excel draws where the edges meet. */}
              <path
                d={`M${PAD - 6} ${PAD}H${PAD - 2}M${PAD} ${PAD - 6}V${PAD - 2}M${W - PAD + 2} ${PAD}H${W - PAD + 6}M${W - PAD} ${PAD - 6}V${PAD - 2}M${PAD - 6} ${H - PAD}H${PAD - 2}M${PAD} ${H - PAD + 2}V${H - PAD + 6}M${W - PAD + 2} ${H - PAD}H${W - PAD + 6}M${W - PAD} ${H - PAD + 2}V${H - PAD + 6}`}
                stroke="#808080"
              />
              {texts}
              {EDGE_KEYS.map((key) => {
                const edge = state(key);
                if (edge === null) return null;
                const drawn: BorderEdge =
                  edge === 'mixed' ? { style: 'thin', color: '#a0a0a0' } : edge;
                return lines[key].map(([x1, y1, x2, y2], index) => (
                  <EdgeLine
                    key={`${key}-${index}`}
                    edge={drawn}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    muted={edge === 'mixed'}
                  />
                ));
              })}
            </svg>
            <div className={styles.edgeRow}>
              {edgeButton('diagonalUp')}
              {edgeButton('left')}
              {edgeButton('insideV')}
              {edgeButton('right')}
              {edgeButton('diagonalDown')}
            </div>
          </div>
        </Section>
        <p className={styles.note}>
          The selected border style can be applied by clicking the presets, preview diagram or the
          buttons above.
        </p>
      </div>
    </div>
  );
}
