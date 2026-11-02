import { useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { ColorField, Radio, Section } from '@/components/office/DialogFields';
import type { OfficeTheme } from '@/components/office/theme';

import type { DataBar } from '../../../../shared/model/conditionalFormat';
import { fromOfficeColor, toOfficeColor } from '../officeColor';

type Settings = Pick<
  DataBar,
  | 'negativeColor'
  | 'negativeBorderColor'
  | 'negativeSameAsPositive'
  | 'negativeBorderSameAsPositive'
  | 'axisPosition'
  | 'axisColor'
>;

/** Negative Value and Axis Settings: how bars below zero and the axis between them look. */
export function NegativeAxisDialog({
  bar,
  theme,
  onOk,
  onCancel,
}: {
  bar: DataBar;
  theme: OfficeTheme;
  onOk: (settings: Settings) => void;
  onCancel: () => void;
}) {
  const [settings, setSettings] = useState<Settings>({
    negativeColor: bar.negativeColor,
    negativeBorderColor: bar.negativeBorderColor,
    negativeSameAsPositive: bar.negativeSameAsPositive,
    negativeBorderSameAsPositive: bar.negativeBorderSameAsPositive,
    axisPosition: bar.axisPosition,
    axisColor: bar.axisColor,
  });
  const set = (patch: Partial<Settings>) => setSettings((current) => ({ ...current, ...patch }));
  const color = (
    label: string,
    value: Settings['axisColor'],
    disabled: boolean,
    pick: (color: NonNullable<Settings['axisColor']>) => void,
  ) => (
    <ColorField
      label={label}
      value={toOfficeColor(value)}
      theme={theme}
      disabled={disabled}
      none={{ label: 'Automatic', value: '#000000' }}
      onChange={(picked) => pick(fromOfficeColor(picked) ?? '#000000')}
    />
  );

  return (
    <Dialog
      title="Negative Value and Axis Settings"
      onOk={() => onOk(settings)}
      onCancel={onCancel}
    >
      <Section title="Negative bar fill color">
        <Radio
          label="Fill color:"
          name="negativeFill"
          checked={!settings.negativeSameAsPositive}
          onChange={() => set({ negativeSameAsPositive: false })}
        />
        {color(
          'Negative fill color',
          settings.negativeColor,
          settings.negativeSameAsPositive,
          (picked) => set({ negativeColor: picked }),
        )}
        <Radio
          label="Apply same fill color as positive bar"
          name="negativeFill"
          checked={settings.negativeSameAsPositive}
          onChange={() => set({ negativeSameAsPositive: true })}
        />
      </Section>
      <Section title="Negative bar border color">
        <Radio
          label="Border color:"
          name="negativeBorder"
          checked={!settings.negativeBorderSameAsPositive}
          onChange={() => set({ negativeBorderSameAsPositive: false })}
        />
        {color(
          'Negative border color',
          settings.negativeBorderColor,
          settings.negativeBorderSameAsPositive,
          (picked) => set({ negativeBorderColor: picked }),
        )}
        <Radio
          label="Apply same border color as positive bar"
          name="negativeBorder"
          checked={settings.negativeBorderSameAsPositive}
          onChange={() => set({ negativeBorderSameAsPositive: true })}
        />
      </Section>
      <Section title="Axis settings">
        <Radio
          label="Automatic (display at variable position based on negative values)"
          name="axis"
          checked={settings.axisPosition === 'automatic'}
          onChange={() => set({ axisPosition: 'automatic' })}
        />
        <Radio
          label="Cell midpoint"
          name="axis"
          checked={settings.axisPosition === 'middle'}
          onChange={() => set({ axisPosition: 'middle' })}
        />
        <Radio
          label="None (show negative value bars in same direction as positive)"
          name="axis"
          checked={settings.axisPosition === 'none'}
          onChange={() => set({ axisPosition: 'none' })}
        />
        {color('Axis color', settings.axisColor, settings.axisPosition === 'none', (picked) =>
          set({ axisColor: picked }),
        )}
      </Section>
    </Dialog>
  );
}
