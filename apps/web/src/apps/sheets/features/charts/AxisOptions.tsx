import { useId } from 'react';

import { Check, Field, Radio, Select } from '@/components/office/DialogFields';
import dialog from '@/components/office/Dialog.module.css';
import { SpinField } from '@/components/office/SpinField';

import {
  isXYType,
  type Chart,
  type ChartAxis,
  type TickLabelPosition,
  type TickMark,
} from '../../shared/model/charts';
import { patchAxis } from './formatPart';
import type { AxisId } from './geometry';
import { count } from './paneFields';
import { AutoNumber, PaneSection } from './PaneSection';
import { axisOf } from './selection';

const DISPLAY_UNITS: readonly (readonly [string, string])[] = [
  ['1', 'None'],
  ['100', 'Hundreds'],
  ['1000', 'Thousands'],
  ['10000', '10000'],
  ['100000', '100000'],
  ['1000000', 'Millions'],
  ['10000000', '10000000'],
  ['100000000', '100000000'],
  ['1000000000', 'Billions'],
  ['1000000000000', 'Trillions'],
];

const TICKS: readonly (readonly [TickMark, string])[] = [
  ['none', 'None'],
  ['inside', 'Inside'],
  ['outside', 'Outside'],
  ['cross', 'Cross'],
];

const LABEL_POSITIONS: readonly (readonly [TickLabelPosition, string])[] = [
  ['nextTo', 'Next to Axis'],
  ['high', 'High'],
  ['low', 'Low'],
  ['none', 'None'],
];

interface Props {
  chart: Chart;
  axis: AxisId;
  onChange: (chart: Chart) => void;
}

/**
 * Format Axis > Axis Options: bounds and units, where the other axis
 * crosses, display units, log scale and order for a value axis; axis type,
 * crossing and position for a category axis; then tick marks, labels and
 * the number format.
 */
export function AxisOptions({ chart, axis, onChange }: Props) {
  const spec = axisOf(chart, axis);
  const name = useId();
  if (!spec) return null;
  const values = axis !== 'category' || isXYType(chart.type);
  const set = (patch: Partial<ChartAxis>) => onChange(patchAxis(chart, axis, patch));
  const crossesAt = typeof spec.crosses === 'number' ? spec.crosses : undefined;

  return (
    <>
      <PaneSection title="Axis Options">
        {values ? (
          <>
            <span className={dialog.fieldLabel}>Bounds</span>
            <AutoNumber label="Minimum" value={spec.min} onChange={(min) => set({ min })} />
            <AutoNumber label="Maximum" value={spec.max} onChange={(max) => set({ max })} />
            <span className={dialog.fieldLabel}>Units</span>
            <AutoNumber
              label="Major"
              value={spec.majorUnit}
              onChange={(majorUnit) => set({ majorUnit })}
            />
            <AutoNumber
              label="Minor"
              value={spec.minorUnit}
              onChange={(minorUnit) => set({ minorUnit })}
            />
          </>
        ) : (
          <>
            <span className={dialog.fieldLabel}>Axis Type</span>
            <Radio
              label="Automatically select based on data"
              name={`${name}-type`}
              checked={(spec.kind ?? 'auto') === 'auto'}
              onChange={() => set({ kind: undefined })}
            />
            <Radio
              label="Text axis"
              name={`${name}-type`}
              checked={spec.kind === 'text'}
              onChange={() => set({ kind: 'text' })}
            />
            <Radio
              label="Date axis"
              name={`${name}-type`}
              checked={spec.kind === 'date'}
              onChange={() => set({ kind: 'date' })}
            />
          </>
        )}
        <span className={dialog.fieldLabel}>
          {axis === 'category' && !isXYType(chart.type)
            ? 'Vertical axis crosses'
            : 'Horizontal axis crosses'}
        </span>
        <Radio
          label="Automatic"
          name={`${name}-crosses`}
          checked={spec.crosses === undefined || spec.crosses === 'autoZero'}
          onChange={() => set({ crosses: 'autoZero' })}
        />
        <Radio
          label={values ? 'Axis value' : 'At category number'}
          name={`${name}-crosses`}
          checked={crossesAt !== undefined}
          onChange={() => set({ crosses: values ? 0 : 1 })}
        />
        {crossesAt !== undefined && (
          <AutoNumber
            label={values ? 'Value' : 'Category'}
            value={crossesAt}
            onChange={(at) => set({ crosses: at ?? 'autoZero' })}
          />
        )}
        <Radio
          label={values ? 'Maximum axis value' : 'At maximum category'}
          name={`${name}-crosses`}
          checked={spec.crosses === 'max'}
          onChange={() => set({ crosses: 'max' })}
        />
        {values ? (
          <>
            <Select
              label="Display units"
              value={String(spec.displayUnits ?? 1)}
              options={DISPLAY_UNITS}
              onChange={(units) => set({ displayUnits: units === '1' ? undefined : Number(units) })}
            />
            <Check
              label="Logarithmic scale"
              checked={spec.logBase !== undefined}
              onChange={(on) => set({ logBase: on ? 10 : undefined })}
            />
            {spec.logBase !== undefined && (
              <SpinField
                label="Base"
                value={spec.logBase}
                {...count(2, 1000)}
                onChange={(logBase) => set({ logBase })}
              />
            )}
            <Check
              label="Values in reverse order"
              checked={spec.reversed}
              onChange={(reversed) => set({ reversed })}
            />
          </>
        ) : (
          <>
            <span className={dialog.fieldLabel}>Axis position</span>
            <Radio
              label="On tick marks"
              name={`${name}-between`}
              checked={spec.between === false}
              onChange={() => set({ between: false })}
            />
            <Radio
              label="Between tick marks"
              name={`${name}-between`}
              checked={spec.between !== false}
              onChange={() => set({ between: true })}
            />
            <Check
              label="Categories in reverse order"
              checked={spec.reversed}
              onChange={(reversed) => set({ reversed })}
            />
          </>
        )}
      </PaneSection>
      <PaneSection title="Tick Marks" defaultOpen={false}>
        <Select
          label="Major type"
          value={spec.majorTickMark}
          options={TICKS}
          onChange={(mark) => set({ majorTickMark: mark as TickMark })}
        />
        <Select
          label="Minor type"
          value={spec.minorTickMark}
          options={TICKS}
          onChange={(mark) => set({ minorTickMark: mark as TickMark })}
        />
      </PaneSection>
      <PaneSection title="Labels" defaultOpen={false}>
        <Select
          label="Label Position"
          value={spec.labelPosition}
          options={LABEL_POSITIONS}
          onChange={(position) => set({ labelPosition: position as TickLabelPosition })}
        />
      </PaneSection>
      <PaneSection title="Number" defaultOpen={false}>
        <FormatCode value={spec.numberFormat} onChange={(numberFormat) => set({ numberFormat })} />
      </PaneSection>
    </>
  );
}

/** The Number section's Format Code; blank is Linked to source. */
export function FormatCode({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange: (code: string | undefined) => void;
}) {
  const id = useId();
  return (
    <>
      <Field label="Format Code" htmlFor={id}>
        <input
          id={id}
          className={dialog.input}
          defaultValue={value ?? ''}
          key={value ?? ''}
          placeholder="General"
          spellCheck={false}
          onBlur={(event) => onChange(event.target.value.trim() || undefined)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') onChange(event.currentTarget.value.trim() || undefined);
          }}
        />
      </Field>
      <Check
        label="Linked to source"
        checked={value === undefined}
        onChange={(linked) => onChange(linked ? undefined : (value ?? 'General'))}
      />
    </>
  );
}
