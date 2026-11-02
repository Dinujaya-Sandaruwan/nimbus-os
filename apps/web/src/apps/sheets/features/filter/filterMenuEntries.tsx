import { colorLabel } from '@/components/office/color';

import type { DynamicFilterType, FilterCriteria } from '../../shared/model/filter';

import { dynamicLabel } from './buttonState';
import type { ColumnKind } from './checklist';
import type { ColumnColors } from './columnColors';
import type { FilterPreset } from './customOperators';
import styles from './FilterMenu.module.css';
import type { MenuEntry } from './MenuList';

/** A sort chosen from the drop-down. */
export type MenuSort =
  | { by: 'value'; descending: boolean }
  | { by: 'cellColor' | 'fontColor'; color: string | null }
  | { by: 'icon'; iconSet: string; iconId?: number };

/** What the drop-down's commands do, all but the checklist. */
export interface FilterMenuActions {
  onSort: (sort: MenuSort) => unknown;
  /** Sort by Color > Custom Sort…, which opens the Sort dialog. */
  onCustomSort?: () => void;
  onFilter: (criteria: FilterCriteria | undefined) => unknown;
  /** Opens Custom AutoFilter on a comparison. */
  onCustom: (preset: FilterPreset) => void;
  /** Opens Top 10 AutoFilter. */
  onTop10: () => void;
}

/** What the drop-down shows besides its checklist. */
export interface FilterMenuState {
  /** The column's header text. */
  column: string;
  kind: ColumnKind;
  criteria?: FilterCriteria;
  sort?: 'ascending' | 'descending';
  colors: ColumnColors;
}

const SORT_LABELS: Record<ColumnKind, [string, string]> = {
  text: ['Sort A to Z', 'Sort Z to A'],
  number: ['Sort Smallest to Largest', 'Sort Largest to Smallest'],
  date: ['Sort Oldest to Newest', 'Sort Newest to Oldest'],
};

const FILTERS_LABEL: Record<ColumnKind, string> = {
  text: 'Text Filters',
  number: 'Number Filters',
  date: 'Date Filters',
};

const separator: MenuEntry = { kind: 'separator' };

function swatch(color: string | null, font: boolean) {
  return (
    <span
      className={styles.swatch}
      data-none={(color === null && !font) || undefined}
      style={
        font
          ? { color: color ?? 'var(--text-primary)', textAlign: 'center', fontWeight: 600 }
          : { background: color ?? undefined }
      }
    >
      {font ? 'Abc' : null}
    </span>
  );
}

const colorName = (color: string | null, font: boolean) =>
  color === null ? (font ? 'Automatic' : 'No Fill') : colorLabel(color);

const iconName = (icon: { iconSet: string; iconId?: number }) =>
  icon.iconId === undefined ? 'No Cell Icon' : `${icon.iconSet} icon ${String(icon.iconId + 1)}`;

/** The entries of Sort by Color or Filter by Color, under their headings. */
function colorEntries(
  colors: ColumnColors,
  verb: 'Sort' | 'Filter',
  pick: {
    color: (cellColor: boolean, color: string | null) => [boolean, () => unknown];
    icon: (icon: { iconSet: string; iconId?: number }) => [boolean, () => unknown];
  },
): MenuEntry[] {
  const entries: MenuEntry[] = [];
  const group = (font: boolean, list: (string | null)[]) => {
    if (!list.length) return;
    entries.push({ kind: 'heading', label: `${verb} by ${font ? 'Font' : 'Cell'} Color` });
    for (const color of list) {
      const [checked, onSelect] = pick.color(!font, color);
      entries.push({
        kind: 'item',
        id: `${verb}-${font ? 'font' : 'cell'}-${String(color)}`,
        label: colorName(color, font),
        icon: swatch(color, font),
        checked,
        onSelect,
      });
    }
  };
  group(false, colors.cell);
  group(true, colors.font);
  if (colors.icons.length) {
    entries.push({ kind: 'heading', label: `${verb} by Cell Icon` });
    for (const icon of colors.icons) {
      const [checked, onSelect] = pick.icon(icon);
      entries.push({
        kind: 'item',
        id: `${verb}-icon-${icon.iconSet}-${String(icon.iconId)}`,
        label: iconName(icon),
        checked,
        onSelect,
      });
    }
  }
  return entries;
}

function presetItem(
  label: string,
  preset: FilterPreset,
  actions: FilterMenuActions,
  criteria?: FilterCriteria,
): MenuEntry {
  return {
    kind: 'item',
    id: `preset-${preset}-${label}`,
    label,
    checked: preset === 'custom' && criteria?.kind === 'custom',
    onSelect: () => actions.onCustom(preset),
  };
}

function dynamicItem(
  type: DynamicFilterType,
  actions: FilterMenuActions,
  criteria?: FilterCriteria,
) {
  return {
    kind: 'item',
    id: `dynamic-${type}`,
    label: dynamicLabel(type),
    checked: criteria?.kind === 'dynamic' && criteria.type === type,
    onSelect: () => actions.onFilter({ kind: 'dynamic', type }),
  } satisfies MenuEntry;
}

const RELATIVE_DATES: DynamicFilterType[][] = [
  ['tomorrow', 'today', 'yesterday'],
  ['nextWeek', 'thisWeek', 'lastWeek'],
  ['nextMonth', 'thisMonth', 'lastMonth'],
  ['nextQuarter', 'thisQuarter', 'lastQuarter'],
  ['nextYear', 'thisYear', 'lastYear'],
];

const PERIODS: DynamicFilterType[] = [
  'Q1',
  'Q2',
  'Q3',
  'Q4',
  ...Array.from({ length: 12 }, (_, i) => `M${String(i + 1)}` as DynamicFilterType),
];

/** Text, Number or Date Filters, by the column's kind. */
function filtersSubmenu(
  kind: ColumnKind,
  actions: FilterMenuActions,
  criteria?: FilterCriteria,
): MenuEntry[] {
  const preset = (label: string, value: FilterPreset) =>
    presetItem(label, value, actions, criteria);
  const custom = preset('Custom Filter…', 'custom');
  if (kind === 'text')
    return [
      preset('Equals…', 'equal'),
      preset('Does Not Equal…', 'notEqual'),
      separator,
      preset('Begins With…', 'beginsWith'),
      preset('Ends With…', 'endsWith'),
      separator,
      preset('Contains…', 'contains'),
      preset('Does Not Contain…', 'notContains'),
      separator,
      custom,
    ];
  if (kind === 'number')
    return [
      preset('Equals…', 'equal'),
      preset('Does Not Equal…', 'notEqual'),
      separator,
      preset('Greater Than…', 'greaterThan'),
      preset('Greater Than Or Equal To…', 'greaterThanOrEqual'),
      preset('Less Than…', 'lessThan'),
      preset('Less Than Or Equal To…', 'lessThanOrEqual'),
      preset('Between…', 'between'),
      separator,
      {
        kind: 'item',
        id: 'top10',
        label: 'Top 10…',
        checked: criteria?.kind === 'top10',
        onSelect: actions.onTop10,
      },
      dynamicItem('aboveAverage', actions, criteria),
      dynamicItem('belowAverage', actions, criteria),
      separator,
      custom,
    ];
  return [
    preset('Equals…', 'equal'),
    separator,
    preset('Before…', 'lessThan'),
    preset('After…', 'greaterThan'),
    preset('Between…', 'between'),
    separator,
    ...RELATIVE_DATES.flatMap((run) => [
      ...run.map((type) => dynamicItem(type, actions, criteria)),
      separator,
    ]),
    dynamicItem('yearToDate', actions, criteria),
    {
      kind: 'item',
      id: 'period',
      label: 'All Dates in the Period',
      checked: criteria?.kind === 'dynamic' && PERIODS.includes(criteria.type),
      submenu: PERIODS.map((type) => dynamicItem(type, actions, criteria)),
    },
    separator,
    custom,
  ];
}

/** The drop-down's commands above its search box, as Excel lists them. */
export function filterMenuEntries(state: FilterMenuState, actions: FilterMenuActions): MenuEntry[] {
  const { kind, criteria, sort, colors } = state;
  const [ascending, descending] = SORT_LABELS[kind];
  const anyColors = colors.cell.length + colors.font.length + colors.icons.length > 0;
  const sortByColor = colorEntries(colors, 'Sort', {
    color: (cellColor, color) => [
      false,
      () => actions.onSort({ by: cellColor ? 'cellColor' : 'fontColor', color }),
    ],
    icon: (icon) => [false, () => actions.onSort({ by: 'icon', ...icon })],
  });
  if (actions.onCustomSort)
    sortByColor.push(separator, {
      kind: 'item',
      id: 'customSort',
      label: 'Custom Sort…',
      onSelect: actions.onCustomSort,
    });
  const filterByColor = colorEntries(colors, 'Filter', {
    color: (cellColor, color) => [
      criteria?.kind === 'color' &&
        criteria.cellColor === cellColor &&
        (typeof criteria.color === 'string' ? criteria.color.toLowerCase() : criteria.color) ===
          color,
      () => actions.onFilter({ kind: 'color', cellColor, color }),
    ],
    icon: (icon) => [
      criteria?.kind === 'icon' &&
        criteria.iconSet === icon.iconSet &&
        criteria.iconId === icon.iconId,
      () => actions.onFilter({ kind: 'icon', ...icon }),
    ],
  });
  const conditional = criteria && ['custom', 'top10', 'dynamic'].includes(criteria.kind);
  return [
    {
      kind: 'item',
      id: 'sortAscending',
      label: ascending,
      checked: sort === 'ascending',
      onSelect: () => actions.onSort({ by: 'value', descending: false }),
    },
    {
      kind: 'item',
      id: 'sortDescending',
      label: descending,
      checked: sort === 'descending',
      onSelect: () => actions.onSort({ by: 'value', descending: true }),
    },
    {
      kind: 'item',
      id: 'sortByColor',
      label: 'Sort by Color',
      disabled: !anyColors,
      submenu: sortByColor,
    },
    separator,
    {
      kind: 'item',
      id: 'clear',
      label: `Clear Filter From "${state.column}"`,
      disabled: !criteria,
      onSelect: () => actions.onFilter(undefined),
    },
    {
      kind: 'item',
      id: 'filterByColor',
      label: 'Filter by Color',
      disabled: !anyColors,
      checked: criteria?.kind === 'color' || criteria?.kind === 'icon',
      submenu: filterByColor,
    },
    {
      kind: 'item',
      id: 'filters',
      label: FILTERS_LABEL[kind],
      checked: Boolean(conditional),
      submenu: filtersSubmenu(kind, actions, criteria),
    },
  ];
}
