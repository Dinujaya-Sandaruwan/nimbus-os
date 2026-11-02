/** The choices File › Print and File › Export share: what goes on the paper. */
import { Check, Select } from '@/components/office/DialogFields';

import { LAYOUTS, RANGES, type PrintLayout, type PrintOptions, type PrintRange } from './sheets';

export function Options({
  value,
  onChange,
}: {
  value: PrintOptions;
  onChange: (next: PrintOptions) => void;
}) {
  return (
    <>
      <Select
        label="Slides"
        value={value.range}
        options={RANGES}
        onChange={(range) => onChange({ ...value, range: range as PrintRange })}
      />
      <Select
        label="Layout"
        value={value.layout}
        options={LAYOUTS}
        onChange={(layout) => onChange({ ...value, layout: layout as PrintLayout })}
      />
      <Check
        label="Include hidden slides"
        checked={value.hidden}
        disabled={value.range === 'current'}
        onChange={(hidden) => onChange({ ...value, hidden })}
      />
    </>
  );
}
