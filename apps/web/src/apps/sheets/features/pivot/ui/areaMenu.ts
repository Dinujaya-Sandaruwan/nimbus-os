import { VALUES_FIELD, type PivotCache, type PivotTable } from '../../../shared/model/pivot';
import { moveField, removeField, type AreaSlot, type PivotArea } from '../definition';

/** One command on an area chip's menu; `null` is a separator. */
export interface AreaCommand {
  label: string;
  disabled: boolean;
  /** The table after the command, or a settings dialog to open. */
  run: () => PivotTable | 'settings';
}

const AREA_LABELS: readonly [PivotArea, string][] = [
  ['pages', 'Move to Report Filter'],
  ['rows', 'Move to Row Labels'],
  ['cols', 'Move to Column Labels'],
  ['data', 'Move to Values'],
];

/** How many chips an area shows. */
export function areaLength(table: PivotTable, area: PivotArea): number {
  return area === 'data' ? table.data.length : table[area].length;
}

/**
 * The menu a chip in the Fields pane's areas opens, as Excel lists it:
 * moves within the area, moves to the other areas, Remove Field and the
 * field's settings.
 */
export function areaMenu(
  cache: PivotCache,
  table: PivotTable,
  slot: AreaSlot,
): (AreaCommand | null)[] {
  const last = areaLength(table, slot.area) - 1;
  const isValues = slot.area !== 'data' && table[slot.area][slot.index] === VALUES_FIELD;
  const move = (index: number) => () =>
    moveField(cache, table, slot, { area: slot.area, index: Math.max(0, index) });
  return [
    { label: 'Move Up', disabled: slot.index === 0, run: move(slot.index - 1) },
    { label: 'Move Down', disabled: slot.index >= last, run: move(slot.index + 1) },
    { label: 'Move to Beginning', disabled: slot.index === 0, run: move(0) },
    { label: 'Move to End', disabled: slot.index >= last, run: move(last) },
    null,
    ...AREA_LABELS.map(([area, label]) => ({
      label,
      disabled: area === slot.area || (isValues && (area === 'pages' || area === 'data')),
      run: () => moveField(cache, table, slot, { area, index: areaLength(table, area) }),
    })),
    null,
    { label: 'Remove Field', disabled: false, run: () => removeField(table, slot) },
    null,
    {
      label: slot.area === 'data' ? 'Value Field Settings…' : 'Field Settings…',
      disabled: isValues,
      run: () => 'settings',
    },
  ];
}
