import { colorLabel, type ColorTheme } from '@/components/office/color';
import { Select } from '@/components/office/DialogFields';

import type { SortOn } from '../../shared/model/sort';
import type { Color } from '../../shared/model/styles';

import { colorHex, sameColor } from './colors';
import { listLabel } from './customLists';
import { orderLabels, type LevelDraft, type SortKey } from './levels';
import type { CellIcon } from './sort';
import styles from './SortDialog.module.css';

const SORT_ON: readonly (readonly [SortOn, string])[] = [
  ['value', 'Cell Values'],
  ['cellColor', 'Cell Color'],
  ['fontColor', 'Font Color'],
  ['icon', 'Conditional Formatting Icon'],
];

const POSITIONS = [
  ['top', 'On Top'],
  ['bottom', 'On Bottom'],
] as const;

/** The Order choice that opens Custom Lists. */
const CUSTOM = 'custom';

/** A colour as the Order list names it. */
function colorName(color: Color | null, font: boolean, theme: ColorTheme): string {
  if (color === null) return font ? 'Automatic' : 'No Cell Color';
  return colorLabel(colorHex(color, theme));
}

/** An icon as the Order list names it, as `3Arrows 2`. */
const iconName = (icon: CellIcon | undefined) =>
  icon ? `${icon.iconSet} ${icon.iconId + 1}` : 'No Cell Icon';

/** One level of the Sort dialog: its key, what it sorts on and the order. */
export function SortLevel({
  name,
  level,
  keys,
  byColumns,
  selected,
  colors,
  icons,
  theme,
  onSelect,
  onChange,
  onCustomList,
}: {
  /** Sort by, or Then by. */
  name: string;
  level: LevelDraft;
  keys: readonly SortKey[];
  byColumns: boolean;
  selected: boolean;
  /** The colours along the level's key, for Cell Color and Font Color. */
  colors: readonly (Color | null)[];
  /** The icons along the level's key, for Conditional Formatting Icon. */
  icons: readonly CellIcon[];
  theme: ColorTheme;
  onSelect: () => void;
  onChange: (level: LevelDraft) => void;
  onCustomList: () => void;
}) {
  const key = keys.find((item) => item.line === level.line);
  const [ascending, descending] = orderLabels(key?.kind ?? 'text');
  const font = level.sortOn === 'fontColor';
  const position = (
    <Select
      label="Position"
      value={level.descending ? 'bottom' : 'top'}
      options={POSITIONS}
      onChange={(value) => onChange({ ...level, descending: value === 'bottom' })}
    />
  );

  let order;
  if (level.sortOn === 'value') {
    const list = level.customList;
    const options: [string, string][] = [
      ['asc', ascending],
      ['desc', descending],
    ];
    if (list) options.push(['list', listLabel(list)], ['listdesc', listLabel([...list].reverse())]);
    options.push([CUSTOM, 'Custom List…']);
    order = (
      <Select
        label="Order"
        value={(list ? 'list' : '') + (level.descending ? 'desc' : list ? '' : 'asc')}
        options={options}
        onChange={(value) => {
          if (value === CUSTOM) {
            onCustomList();
            return;
          }
          const next: LevelDraft = { ...level, descending: value.endsWith('desc') };
          if (!value.startsWith('list')) delete next.customList;
          onChange(next);
        }}
      />
    );
  } else if (level.sortOn === 'icon') {
    const shown = [...icons];
    const index = shown.findIndex(
      (icon) => icon.iconSet === level.iconSet && icon.iconId === level.iconId,
    );
    order = (
      <div className={styles.order}>
        <Select
          label="Icon"
          value={index < 0 ? 'none' : String(index)}
          options={[
            ['none', iconName(undefined)],
            ...shown.map((icon, i) => [String(i), iconName(icon)] as const),
          ]}
          onChange={(value) => {
            const icon = shown[Number(value)];
            const next: LevelDraft = { ...level };
            delete next.iconId;
            if (value !== 'none' && icon) Object.assign(next, icon);
            onChange(next);
          }}
        />
        {position}
      </div>
    );
  } else {
    const shown = [...colors];
    const chosen = level.color ?? null;
    let index = shown.findIndex((color) => sameColor(color, chosen, theme));
    if (index < 0) index = shown.push(chosen) - 1;
    order = (
      <div className={styles.order}>
        <span
          className={styles.swatch}
          data-none={chosen === null || undefined}
          style={chosen === null ? undefined : { background: colorHex(chosen, theme) }}
          aria-hidden="true"
        />
        <Select
          label={font ? 'Font Color' : 'Cell Color'}
          value={String(index)}
          options={shown.map((color, i) => [String(i), colorName(color, font, theme)] as const)}
          onChange={(value) => onChange({ ...level, color: shown[Number(value)] ?? null })}
        />
        {position}
      </div>
    );
  }

  return (
    <div
      className={styles.level}
      role="group"
      aria-label={name}
      data-selected={selected || undefined}
      onPointerDown={onSelect}
      onFocus={onSelect}
    >
      <span className={styles.levelName}>{name}</span>
      <Select
        label={byColumns ? 'Row' : 'Column'}
        value={level.line === null ? '' : String(level.line)}
        options={keys.map((item) => [String(item.line), item.name] as const)}
        onChange={(value) => onChange({ ...level, line: Number(value) })}
      />
      <Select
        label="Sort On"
        value={level.sortOn}
        options={SORT_ON}
        onChange={(value) =>
          onChange({ line: level.line, sortOn: value as SortOn, descending: false })
        }
      />
      {order}
    </div>
  );
}
