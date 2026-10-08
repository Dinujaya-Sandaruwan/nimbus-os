/**
 * Data > Outline: Group, Ungroup, Auto Outline, Clear Outline, Show and
 * Hide Detail, Subtotal and the outline bar. The model is
 * `Sheet.outline` (shared/model/outline), read and written to .xlsx by
 * the core reader and writer; hidden detail lives in `hiddenRows`/`hiddenCols`.
 *
 * Every action reads one axis with `axisOf(sheet, axis)`, transforms it
 * and stores `sheetPatch(sheet, axis, next)`:
 * - Group (Shift+Alt+Right) / Ungroup (Shift+Alt+Left) on whole rows or
 *   columns use `group` / `ungroup` directly; on a cell range open
 *   `GroupDialog` first. `group` returns `{ problem: GROUP_TOO_DEEP }` past level 7.
 * - Show Detail / Hide Detail: `showDetail` / `hideDetail` at the active row (or column).
 * - Clear Outline: `clearOutline` on both axes.
 * - Auto Outline: `autoOutline(sheet, range)` gives level maps for both
 *   axes, or `{ problem: NO_OUTLINE }` to show in an alert.
 * - Settings (the group's launcher): `OutlineSettingsDialog`; OK sets
 *   `outline.summaryBelow/summaryRight`, Create runs Auto Outline with them.
 *
 * Outline bar: when `outlineDepth(outline, axis)` > 0 the grid reserves
 * `outlineBarSize(depth)` beside its headers and mounts `OutlineBar` with
 * `outlineGroups(axisOf(sheet, axis))`; `onLevel` stores `showLevel`,
 * `onToggle` stores `toggleGroup`.
 *
 * Subtotal: `SubtotalDialog` lists `columnLabels(sheet, list)`. OK with
 * `replace` first deletes `subtotalRows(sheet, list)` (bottom first) and
 * the outline, then applies `subtotalPlan(sheet, list, choice)`: insert a
 * row at `before + k` for the k-th insert, put its cells (bold labels),
 * set `outline.rows = levels` with `summaryBelow`, and page breaks below
 * `pageBreaks`. Remove All deletes `subtotalRows` and clears the row outline.
 */
export {
  axisOf,
  clearOutline,
  group,
  GROUP_TOO_DEEP,
  hideDetail,
  outlineGroups,
  sheetPatch,
  showDetail,
  showLevel,
  toggleGroup,
  ungroup,
  type Axis,
  type AxisOutline,
  type OutlineGroup,
} from './logic/group';
export { autoOutline, formulaRanges, NO_OUTLINE } from './logic/auto';
export {
  columnLabels,
  SUBTOTAL_FUNCTIONS,
  subtotalPlan,
  subtotalRows,
  type SubtotalCell,
  type SubtotalFunction,
  type SubtotalInsert,
  type SubtotalOptions,
  type SubtotalPlan,
} from './logic/subtotal';
export { GroupDialog } from './components/GroupDialog';
export { OUTLINE_STEP, OutlineBar, outlineBarSize } from './components/OutlineBar';
export { OutlineBars, OutlineFrame } from './components/OutlineBars';
export { OutlineSettingsDialog, type OutlineDirection } from './components/OutlineSettingsDialog';
export { SubtotalDialog, type SubtotalChoice } from './components/SubtotalDialog';
export { OutlineRibbonGroup } from './components/OutlineRibbonGroup';
export { OutlineGroupHost, OutlineSettingsHost, SubtotalHost } from './components/OutlineHosts';
export {
  OUTLINE_GROUP,
  OUTLINE_SETTINGS,
  SUBTOTAL_DIALOG,
  outlineKeyDown,
} from './outlineCommands';
