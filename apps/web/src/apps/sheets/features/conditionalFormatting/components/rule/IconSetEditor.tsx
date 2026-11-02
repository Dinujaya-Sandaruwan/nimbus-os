import { DialogButton } from '@/components/office/Dialog';
import { Check, Select } from '@/components/office/DialogFields';

import {
  createIconSet,
  iconCount,
  type CfIcon,
  type Cfvo,
  type CfvoType,
  type IconSet,
  type IconSetName,
} from '../../../../shared/model/conditionalFormat';
import { CfIconGlyph } from '../CfIconGlyph';
import { ICON_SET_GROUPS, ICONS } from '../iconCatalog';

import { TextBox } from './fields';
import styles from './RuleDialog.module.css';

const STYLE_OPTIONS = ICON_SET_GROUPS.flatMap((group) => group.sets);

const NONE = 'none';
const ICON_OPTIONS: readonly (readonly [string, string])[] = [
  ...STYLE_OPTIONS.flatMap(([set]) =>
    ICONS[set].map((info, index) => [`${set}:${String(index)}`, info.label] as const),
  ),
  [NONE, 'No Cell Icon'],
];

const keyOf = (icon: CfIcon | null) => (icon ? `${icon.set}:${String(icon.index)}` : NONE);

function iconOf(key: string): CfIcon | null {
  if (key === NONE) return null;
  const [set = '', index = '0'] = key.split(':');
  return { set: set as IconSetName, index: Number(index) };
}

const THRESHOLD_TYPES: readonly (readonly [CfvoType, string])[] = [
  ['num', 'Number'],
  ['percent', 'Percent'],
  ['formula', 'Formula'],
  ['percentile', 'Percentile'],
];

/** The icon a threshold shows, after Reverse Icon Order and any icons picked one by one. */
function shownIcon(set: IconSet, threshold: number): CfIcon | null {
  const count = set.icons?.length ?? iconCount(set.name);
  const slot = set.reverse ? count - 1 - threshold : threshold;
  return set.icons ? (set.icons[slot] ?? null) : { set: set.name, index: slot };
}

/**
 * Icon Sets: the Icon Style, Reverse Icon Order, Show Icon Only, and a row
 * per icon, highest values' first, saying when it shows.
 */
export function IconSetEditor({
  set,
  onChange,
}: {
  set: IconSet;
  onChange: (set: IconSet) => void;
}) {
  const count = set.thresholds.length;
  const rows = Array.from({ length: count }, (_, row) => count - 1 - row);

  const pickStyle = (name: IconSetName) => {
    const fresh = createIconSet(name);
    // Excel keeps the thresholds when the new style has as many icons.
    const thresholds = fresh.thresholds.length === count ? set.thresholds : fresh.thresholds;
    onChange({ ...fresh, thresholds, reverse: set.reverse, showValue: set.showValue });
  };

  const pickIcon = (threshold: number, icon: CfIcon | null) => {
    const slot = set.reverse ? count - 1 - threshold : threshold;
    const icons =
      set.icons ??
      Array.from({ length: count }, (_, i): CfIcon | null => ({ set: set.name, index: i }));
    const next = icons.map((current, i) => (i === slot ? icon : current));
    const own = next.every((current, i) => current?.set === set.name && current.index === i);
    const { icons: _drop, ...rest } = set;
    onChange(own ? rest : { ...rest, icons: next });
  };

  const setThreshold = (index: number, patch: Partial<Cfvo>) =>
    onChange({
      ...set,
      thresholds: set.thresholds.map((cfvo, i) => (i === index ? { ...cfvo, ...patch } : cfvo)),
    });

  const custom = set.icons !== undefined;

  return (
    <>
      <div className={styles.row}>
        <Select
          label="Icon Style:"
          value={custom ? 'custom' : set.name}
          options={custom ? [['custom', 'Custom'], ...STYLE_OPTIONS] : STYLE_OPTIONS}
          onChange={(value) => {
            if (value !== 'custom') pickStyle(value as IconSetName);
          }}
        />
        <DialogButton onClick={() => onChange({ ...set, reverse: !set.reverse })}>
          Reverse Icon Order
        </DialogButton>
        <Check
          label="Show Icon Only"
          checked={!set.showValue}
          onChange={(checked) => onChange({ ...set, showValue: !checked })}
        />
      </div>
      <p className={styles.note}>Display each icon according to these rules:</p>
      {rows.map((threshold, row) => {
        const icon = shownIcon(set, threshold);
        const cfvo = set.thresholds[threshold];
        const above = set.thresholds[threshold + 1];
        const label = `Icon ${String(row + 1)}`;
        return (
          <div key={threshold} role="group" aria-label={label} className={styles.iconRow}>
            <CfIconGlyph icon={icon ?? { set: set.name, index: -1 }} />
            <Select
              label={`${label}:`}
              value={keyOf(icon)}
              options={ICON_OPTIONS}
              onChange={(value) => pickIcon(threshold, iconOf(value))}
            />
            {threshold > 0 && cfvo ? (
              <>
                <span>
                  {row === 0
                    ? 'when value is'
                    : `when ${above?.gte === false ? '<=' : '<'} ${above?.value ?? ''} and`}
                </span>
                <Select
                  label={`${label} Operator:`}
                  value={cfvo.gte === false ? '>' : '>='}
                  options={[
                    ['>=', '>='],
                    ['>', '>'],
                  ]}
                  onChange={(value) => setThreshold(threshold, { gte: value === '>=' })}
                />
                <TextBox
                  label={`${label} Value:`}
                  value={cfvo.value ?? ''}
                  onChange={(value) => setThreshold(threshold, { value: value.replace(/^=/, '') })}
                />
                <Select
                  label={`${label} Type:`}
                  value={cfvo.type}
                  options={THRESHOLD_TYPES}
                  onChange={(value) => setThreshold(threshold, { type: value as CfvoType })}
                />
              </>
            ) : (
              <span>{`when ${above?.gte === false ? '<=' : '<'} ${above?.value ?? ''}`}</span>
            )}
          </div>
        );
      })}
    </>
  );
}
