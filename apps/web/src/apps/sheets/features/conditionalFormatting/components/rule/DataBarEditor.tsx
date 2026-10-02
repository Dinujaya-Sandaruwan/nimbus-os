import { DialogButton } from '@/components/office/Dialog';
import { Check, ColorField, Section, Select } from '@/components/office/DialogFields';
import type { OfficeTheme } from '@/components/office/theme';

import type { CfvoType, DataBar } from '../../../../shared/model/conditionalFormat';
import { resolveColor } from '../../logic/colors';
import { fromOfficeColor, toOfficeColor } from '../officeColor';

import { CfvoField } from './fields';
import styles from './RuleDialog.module.css';

const MIN_TYPES: readonly CfvoType[] = [
  'autoMin',
  'min',
  'num',
  'percent',
  'formula',
  'percentile',
];
const MAX_TYPES: readonly CfvoType[] = [
  'autoMax',
  'max',
  'num',
  'percent',
  'formula',
  'percentile',
];

/**
 * Data Bar: the Minimum and Maximum, Show Bar Only, the bar's fill,
 * border and direction, and Negative Value and Axis settings.
 */
export function DataBarEditor({
  bar,
  theme,
  onChange,
  onNegativeAxis,
}: {
  bar: DataBar;
  theme: OfficeTheme;
  onChange: (bar: DataBar) => void;
  /** Opens Negative Value and Axis Settings, drawn outside this dialog. */
  onNegativeAxis: () => void;
}) {
  const set = (patch: Partial<DataBar>) => onChange({ ...bar, ...patch });
  const fill = resolveColor(bar.color, theme.colors);

  return (
    <>
      <Check
        label="Show Bar Only"
        checked={!bar.showValue}
        onChange={(checked) => set({ showValue: !checked })}
      />
      <div className={styles.columns}>
        <div className={styles.column}>
          <strong>Minimum</strong>
          <CfvoField
            label="Minimum"
            cfvo={bar.min}
            types={MIN_TYPES}
            onChange={(min) => set({ min })}
          />
        </div>
        <div className={styles.column}>
          <strong>Maximum</strong>
          <CfvoField
            label="Maximum"
            cfvo={bar.max}
            types={MAX_TYPES}
            onChange={(max) => set({ max })}
          />
        </div>
      </div>
      <Section title="Bar Appearance:">
        <div className={styles.columns}>
          <div className={styles.column}>
            <Select
              label="Fill"
              value={bar.gradient ? 'gradient' : 'solid'}
              options={[
                ['solid', 'Solid Fill'],
                ['gradient', 'Gradient Fill'],
              ]}
              onChange={(value) => set({ gradient: value === 'gradient' })}
            />
            <ColorField
              label="Fill Color"
              value={toOfficeColor(bar.color)}
              theme={theme}
              none={{ label: 'Automatic', value: '#638ec6' }}
              onChange={(picked) => set({ color: fromOfficeColor(picked) ?? '#638EC6' })}
            />
          </div>
          <div className={styles.column}>
            <Select
              label="Border"
              value={bar.border ? 'solid' : 'none'}
              options={[
                ['none', 'No Border'],
                ['solid', 'Solid Border'],
              ]}
              onChange={(value) => set({ border: value === 'solid' })}
            />
            <ColorField
              label="Border Color"
              value={toOfficeColor(bar.borderColor)}
              theme={theme}
              disabled={!bar.border}
              none={{ label: 'Automatic', value: '#638ec6' }}
              onChange={(picked) => set({ borderColor: fromOfficeColor(picked) ?? bar.color })}
            />
          </div>
        </div>
        <div className={styles.row}>
          <DialogButton onClick={onNegativeAxis}>Negative Value and Axis...</DialogButton>
          <Select
            label="Bar Direction:"
            value={bar.direction}
            options={[
              ['context', 'Context'],
              ['leftToRight', 'Left-to-Right'],
              ['rightToLeft', 'Right-to-Left'],
            ]}
            onChange={(value) => set({ direction: value as DataBar['direction'] })}
          />
        </div>
      </Section>
      <div role="img" aria-label="Preview" className={styles.preview}>
        <div
          className={styles.bar}
          style={{
            background: bar.gradient ? `linear-gradient(to right, ${fill}, #ffffff)` : fill,
            borderColor: bar.border ? resolveColor(bar.borderColor, theme.colors) : 'transparent',
            marginLeft: bar.direction === 'rightToLeft' ? 'auto' : undefined,
          }}
        />
      </div>
    </>
  );
}
