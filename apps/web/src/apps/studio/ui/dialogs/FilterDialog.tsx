/**
 * A filter's settings, laid out from its parameters and previewed on the
 * layer. It starts from the last values used with the same filter.
 */
import { useEffect, useMemo, useState } from 'react';

import {
  defaultFilterValues,
  findFilter,
  runFilter,
  type FilterParam,
  type FilterValues,
} from '../../engine/filters';
import type { Pixels } from '../../engine/pixels';
import type { ToolApi } from '../../tools/types';
import { Dialog, DialogButton } from './Dialog';
import { CheckField, ChoiceField, NumberField } from './fields';
import { useTargetPreview } from './use-target-preview';

function ParamField({
  param,
  values,
  onChange,
}: {
  param: FilterParam;
  values: FilterValues;
  onChange: (key: string, value: number | string | boolean) => void;
}) {
  const value = values[param.key] ?? param.default;
  switch (param.kind) {
    case 'range':
      return (
        <NumberField
          label={param.label}
          value={typeof value === 'number' ? value : Number(value) || 0}
          min={param.min}
          max={param.max}
          step={param.step}
          unit={param.unit}
          onChange={(v) => onChange(param.key, v)}
        />
      );
    case 'choice':
      return (
        <ChoiceField
          label={param.label}
          value={String(value)}
          options={param.options}
          onChange={(v) => onChange(param.key, v)}
        />
      );
    case 'toggle':
      return (
        <CheckField
          label={param.label}
          checked={value === true}
          onChange={(v) => onChange(param.key, v)}
        />
      );
  }
}

export function FilterDialog({
  api,
  id,
  onClose,
}: {
  api: ToolApi;
  id: string;
  onClose: () => void;
}) {
  const filter = findFilter(id);
  const [values, setValues] = useState<FilterValues>(() => {
    const last = api.store.getState().lastFilter;
    const defaults = filter ? defaultFilterValues(filter) : {};
    return last?.id === id ? { ...defaults, ...last.values } : defaults;
  });
  // One seed per dialog, so random filters don't flicker while previewing
  // and OK gives exactly what was shown.
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  const op = useMemo(
    () => (pixels: Pixels) => {
      const { foreground, background } = api.store.getState();
      return runFilter(id, pixels, values, { foreground, background, seed });
    },
    [api, id, values, seed],
  );
  const preview = useTargetPreview(api, op);

  const missing = !filter || !preview.target;
  useEffect(() => {
    if (missing) onClose();
  }, [missing, onClose]);
  if (!filter || missing) return null;
  const random = filter.group === 'Noise' || filter.group === 'Render';

  return (
    <Dialog
      title={filter.name}
      width={320}
      preview={{ on: preview.on, toggle: preview.setOn, working: preview.working }}
      onOk={() => {
        preview.apply(filter.name);
        api.store.getState().set({ lastFilter: { id, values } });
        onClose();
      }}
      onCancel={() => {
        preview.cancel();
        onClose();
      }}
      extra={
        <>
          <DialogButton onClick={() => setValues(defaultFilterValues(filter))}>Reset</DialogButton>
          {random && (
            <DialogButton onClick={() => setSeed(Math.floor(Math.random() * 2 ** 31))}>
              Randomize
            </DialogButton>
          )}
        </>
      }
    >
      {filter.params.map((param) => (
        <ParamField
          key={param.key}
          param={param}
          values={values}
          onChange={(key, v) => setValues((current) => ({ ...current, [key]: v }))}
        />
      ))}
    </Dialog>
  );
}
