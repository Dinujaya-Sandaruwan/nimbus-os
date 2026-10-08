import { ChevronDown } from 'lucide-react';
import { useState } from 'react';

import { ColorPalette } from '@/components/office/ColorPalette';
import { ColorField, Field } from '@/components/office/DialogFields';
import { Popover } from '@/components/office/Popover';
import { OFFICE_THEME } from '@/components/office/theme';

import type { Color, Fill, FillPattern } from '../../../shared/model/styles';
import { cssColor } from '../../../shared/render/colors';
import { fillBackground, patternTile } from '../../../shared/render/fillCss';
import { fromOfficeColor, toOfficeColor } from '../../../shared/render/officeColor';

import { FillEffects } from './FillEffects';
import styles from './FormatCells.module.css';
import type { TabProps } from './formatCells';

/** The Pattern Style grid in Excel's order: the greys, then the stripes and hatches. */
const PATTERNS: readonly [FillPattern, string][] = [
  ['solid', 'Solid'],
  ['darkGray', '75% Gray'],
  ['mediumGray', '50% Gray'],
  ['lightGray', '25% Gray'],
  ['gray125', '12.5% Gray'],
  ['gray0625', '6.25% Gray'],
  ['darkHorizontal', 'Horizontal Stripe'],
  ['darkVertical', 'Vertical Stripe'],
  ['darkDown', 'Reverse Diagonal Stripe'],
  ['darkUp', 'Diagonal Stripe'],
  ['darkGrid', 'Diagonal Crosshatch'],
  ['darkTrellis', 'Thick Diagonal Crosshatch'],
  ['lightHorizontal', 'Thin Horizontal Stripe'],
  ['lightVertical', 'Thin Vertical Stripe'],
  ['lightDown', 'Thin Reverse Diagonal Stripe'],
  ['lightUp', 'Thin Diagonal Stripe'],
  ['lightGrid', 'Thin Horizontal Crosshatch'],
  ['lightTrellis', 'Thin Diagonal Crosshatch'],
];

const AUTOMATIC = { label: 'Automatic', value: 'auto', swatch: '#000000' };
const NO_COLOR = { label: 'No Color', value: 'none' };

/** How a pattern looks in `color` on white, for its swatch. */
const patternSwatch = (pattern: FillPattern, color: string) =>
  pattern === 'solid' ? color : `${patternTile(pattern, color)} 0 0 / 8px 8px, #ffffff`;

/**
 * Format Cells ▸ Fill: a background colour, a pattern drawn over it in
 * its own colour, or a gradient from Fill Effects.
 */
export function FillTab({ style, mixed, change }: TabProps) {
  const fill = mixed('fill') ? undefined : style.fill;
  const [patternColor, setPatternColor] = useState<Color | null>(fill?.patternColor ?? null);
  const [effects, setEffects] = useState(false);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const pattern = fill && fill.pattern !== 'solid' ? fill.pattern : null;
  const background = fill && !fill.gradient ? toOfficeColor(fill.color) : undefined;
  const setFill = (next: Fill | null) => change({ fill: next });
  const shownPatternColor = cssColor(patternColor, '#000000') ?? '#000000';

  const pickBackground = (color: string) => {
    const picked = fromOfficeColor(color);
    if (pattern) setFill({ ...(fill ?? { pattern }), pattern, color: picked ?? '#FFFFFF' });
    else setFill(picked === null ? null : { pattern: 'solid', color: picked });
  };

  const pickPattern = (next: FillPattern) => {
    setAnchor(null);
    if (next === 'solid') setFill({ pattern: 'solid', color: patternColor ?? '#000000' });
    else
      setFill({
        pattern: next,
        color: fill && !fill.gradient && fill.color ? fill.color : '#FFFFFF',
        patternColor: patternColor ?? undefined,
      });
  };

  return (
    <div className={styles.stack}>
      <div className={styles.columns}>
        <div className={styles.stack}>
          <Field label="Background Color:">
            <div className={styles.palette}>
              <ColorPalette
                theme={OFFICE_THEME}
                value={fill === null ? 'none' : background}
                none={NO_COLOR}
                onPick={pickBackground}
              />
            </div>
          </Field>
          <div>
            <button type="button" className={styles.button} onClick={() => setEffects(true)}>
              Fill Effects...
            </button>
          </div>
        </div>
        <div className={styles.stack}>
          <ColorField
            label="Pattern Color:"
            value={toOfficeColor(patternColor) ?? 'auto'}
            theme={OFFICE_THEME}
            none={AUTOMATIC}
            onChange={(color) => {
              const picked = fromOfficeColor(color);
              setPatternColor(picked);
              if (fill && pattern) setFill({ ...fill, patternColor: picked ?? undefined });
            }}
          />
          <Field label="Pattern Style:">
            <button
              type="button"
              className={styles.patternField}
              aria-haspopup="dialog"
              aria-expanded={anchor !== null}
              aria-label="Pattern Style"
              onClick={(event) => {
                const button = event.currentTarget;
                setAnchor((current) => (current ? null : button));
              }}
            >
              <span
                className={styles.patternChip}
                style={{
                  background: pattern ? patternSwatch(pattern, shownPatternColor) : 'transparent',
                }}
              />
              <span style={{ flex: 1 }} />
              <ChevronDown size={12} />
            </button>
          </Field>
          {anchor && (
            <Popover anchor={anchor} onClose={() => setAnchor(null)} label="Pattern Style">
              <div className={styles.patterns}>
                {PATTERNS.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={styles.pattern}
                    title={label}
                    aria-label={label}
                    aria-pressed={(pattern ?? (fill ? 'solid' : null)) === id}
                    style={{ background: patternSwatch(id, shownPatternColor) }}
                    onClick={() => pickPattern(id)}
                  />
                ))}
              </div>
            </Popover>
          )}
        </div>
      </div>
      <Field label="Sample">
        <div
          className={styles.fillSample}
          data-testid="fill-sample"
          style={{ background: fillBackground(fill ?? null) ?? '#ffffff' }}
        />
      </Field>
      {effects && (
        <FillEffects
          gradient={fill?.gradient}
          onCancel={() => setEffects(false)}
          onOk={(gradient) => {
            setEffects(false);
            setFill({ pattern: 'solid', color: gradient.stops[0]?.color ?? '#FFFFFF', gradient });
          }}
        />
      )}
    </div>
  );
}
