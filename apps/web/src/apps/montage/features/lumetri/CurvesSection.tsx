/**
 * Lumetri's Curves section, as in Premiere: RGB Curves, with the master
 * curve and one per channel, and Hue Saturation Curves, which change
 * saturation, hue and brightness by hue (or saturation by brightness).
 * One curve of each is shown at a time, picked from the row above it.
 */
import { useState } from 'react';

import type { ParamDef, Values } from '../../shared/effects/types';
import type { CurvePoints } from '../../shared/effects/video/curves';
import type { ParamValue } from '../../shared/model/types';
import type { CurveMode } from './curve-points';
import { CurveEditor } from './CurveEditor';
import styles from './LumetriColor.module.css';

interface Choice {
  key: string;
  label: string;
  stroke: string;
  mode: CurveMode;
}

const TONE: readonly Choice[] = [
  { key: 'curveMaster', label: 'Master', stroke: '#f2f2f2', mode: 'tone' },
  { key: 'curveRed', label: 'Red', stroke: '#ff5a5a', mode: 'tone' },
  { key: 'curveGreen', label: 'Green', stroke: '#5ade6a', mode: 'tone' },
  { key: 'curveBlue', label: 'Blue', stroke: '#6a8cff', mode: 'tone' },
];

const HUE: readonly Choice[] = [
  { key: 'hueSat', label: 'Hue vs Sat', stroke: '#f2f2f2', mode: 'hue' },
  { key: 'hueHue', label: 'Hue vs Hue', stroke: '#f2f2f2', mode: 'hue' },
  { key: 'hueLuma', label: 'Hue vs Luma', stroke: '#f2f2f2', mode: 'hue' },
  { key: 'lumaSat', label: 'Luma vs Sat', stroke: '#f2f2f2', mode: 'level' },
];

interface Props {
  params: readonly ParamDef[];
  values: Values;
  field: (def: ParamDef) => {
    onDrag: () => (value: ParamValue) => void;
    onSet: (value: ParamValue) => void;
  };
}

function CurveGroup({
  title,
  choices,
  height,
  params,
  values,
  field,
}: Props & { title: string; choices: readonly Choice[]; height: number }) {
  const [shown, setShown] = useState(choices[0]?.key);
  const choice = choices.find((c) => c.key === shown) ?? choices[0];
  const def = params.find((p) => p.key === choice?.key);
  if (!choice || !def) return null;
  const value = values[def.key];
  const points: CurvePoints = typeof value === 'object' ? value : [];
  return (
    <div className={styles.curveGroup}>
      <div className={styles.curveHead}>
        <span className={styles.name}>{title}</span>
        <div className={styles.chips} role="radiogroup" aria-label={title}>
          {choices.map((c) => (
            <button
              key={c.key}
              type="button"
              role="radio"
              aria-checked={c.key === choice.key}
              className={styles.chip}
              style={c.mode === 'tone' && c.key !== 'curveMaster' ? { color: c.stroke } : undefined}
              onClick={() => {
                setShown(c.key);
              }}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>
      <CurveEditor
        key={choice.key}
        label={def.name}
        points={points}
        mode={choice.mode}
        stroke={choice.stroke}
        width={232}
        height={height}
        {...field(def)}
      />
    </div>
  );
}

export function CurvesSection(props: Props) {
  return (
    <>
      <CurveGroup {...props} title="RGB Curves" choices={TONE} height={180} />
      <CurveGroup {...props} title="Hue Saturation Curves" choices={HUE} height={116} />
    </>
  );
}
