import { ColorField } from '@/components/office/DialogFields';
import type { OfficeTheme } from '@/components/office/theme';

import type { ColorScale, CfvoType } from '../../../../shared/model/conditionalFormat';
import { resolveColor } from '../../logic/colors';
import { fromOfficeColor, toOfficeColor } from '../officeColor';

import { CfvoField } from './fields';
import styles from './RuleDialog.module.css';

const ENDS: Record<'min' | 'mid' | 'max', readonly CfvoType[]> = {
  min: ['min', 'num', 'percent', 'formula', 'percentile'],
  mid: ['num', 'percent', 'formula', 'percentile'],
  max: ['max', 'num', 'percent', 'formula', 'percentile'],
};

/**
 * 2-Color Scale and 3-Color Scale: a Type, Value and Color column for the
 * Minimum, Midpoint and Maximum, with the scale previewed beneath.
 */
export function ScaleEditor({
  scale,
  theme,
  onChange,
}: {
  scale: ColorScale;
  theme: OfficeTheme;
  onChange: (scale: ColorScale) => void;
}) {
  const names =
    scale.stops.length === 3 ? ['Minimum', 'Midpoint', 'Maximum'] : ['Minimum', 'Maximum'];
  const kinds =
    scale.stops.length === 3 ? (['min', 'mid', 'max'] as const) : (['min', 'max'] as const);
  const setStop = (index: number, patch: Partial<ColorScale['stops'][number]>) =>
    onChange({
      stops: scale.stops.map((stop, i) => (i === index ? { ...stop, ...patch } : stop)),
    });
  const hexes = scale.stops.map((stop) => resolveColor(stop.color, theme.colors));

  return (
    <>
      <div className={styles.columns}>
        {scale.stops.map((stop, index) => (
          <div key={names[index]} className={styles.column}>
            <strong>{names[index]}</strong>
            <CfvoField
              label={names[index] ?? ''}
              cfvo={stop.cfvo}
              types={ENDS[kinds[index] ?? 'mid']}
              onChange={(cfvo) => setStop(index, { cfvo })}
            />
            <ColorField
              label={`${names[index] ?? ''} Color:`}
              value={toOfficeColor(stop.color)}
              theme={theme}
              none={{ label: 'Automatic', value: '#000000' }}
              onChange={(picked) => setStop(index, { color: fromOfficeColor(picked) ?? '#000000' })}
            />
          </div>
        ))}
      </div>
      <div
        role="img"
        aria-label="Preview"
        className={styles.preview}
        style={{ background: `linear-gradient(to right, ${hexes.join(', ')})` }}
      />
    </>
  );
}
