/**
 * PivotTables: the cache read from a source, the table's layout, what it
 * shows cell by cell, and its dialogs and Fields pane. Nothing here keeps
 * state; the app holds the workbook and calls these.
 *
 * - Making, changing, refreshing, moving and deleting a table in a window,
 *   each one undoable step: `createPivot`, `updatePivot`, `refreshCache`
 *   and the rest of commands.ts.
 * - Insert > PivotTable: `CreatePivotDialog`, then `newPivot(...)`; pass
 *   `pivotXlsx` in the xlsx extensions so the parts round-trip.
 * - Each change to a table (Fields pane, dialogs, filter menus) answers a
 *   new `PivotTable` for the app to put back in `sheet.pivots`.
 * - `computePivot` / `renderOf` give the cells to paint; `pivotDataSource`
 *   is the engine's GETPIVOTDATA hook.
 */
export {
  cacheFromWorkbook,
  currentRegion,
  nextCacheId,
  nextPivotName,
  PivotSourceError,
  sourceText,
} from './cache';
export {
  changeSource,
  clearPivot,
  createPivot,
  deletePivot,
  movePivot,
  PIVOT_FIELDS_PANE,
  PIVOT_OVERLAP,
  proposedSource,
  refreshAll,
  refreshCache,
  selectedPivot,
  updatePivot,
  type PivotResult,
} from './commands';
export { computePivot, type ComputeOptions } from './compute';
export {
  activePivotCell,
  clearActivePivot,
  openActiveFieldSettings,
  PIVOT_NAME_EMPTY,
  PIVOT_NAME_TAKEN,
  PIVOT_OPTIONS,
  refreshActivePivot,
  refreshAllPivots,
  setPivotOptions,
  toggleFieldList,
  togglePivotOption,
} from './analyze';
export {
  setBlankRows,
  setGrandTotals,
  setPivotStyle,
  setRepeatLabels,
  setReportLayout,
  setStyleOption,
  setSubtotals,
  subtotalPlacement,
  type GrandTotals,
  type PivotStyleOption,
  type SubtotalPlacement,
} from './design';
export {
  draftPivot,
  insertRecommendedPivot,
  openRecommendedPivots,
  PIVOT_CREATE,
  PIVOT_FIELD_SETTINGS,
  PIVOT_RECOMMENDED,
  PIVOT_VALUE_SETTINGS,
  tableNames,
} from './insert';
export {
  addField,
  applyRecommendation,
  fieldName,
  fieldUsed,
  moveField,
  newPivot,
  recommendPivots,
  refreshPivot,
  removeField,
  setDataField,
  toggleField,
  type AreaSlot,
  type NewPivot,
  type PivotArea,
  type Recommendation,
} from './definition';
export { clearFieldFilters, fieldFiltered, setFieldFilter } from './filters';
export {
  CANNOT_GROUP,
  defaultGroupSpec,
  groupField,
  refreshGroups,
  ungroupField,
  type GroupSpec,
} from './group';
export { fieldItems, fieldKind } from './items';
export {
  drillThrough,
  pivotAt,
  pivotDataSource,
  renderOf,
  type DrillThrough,
  type PivotHit,
} from './query';
export type { PivotCell, PivotRender } from './render';
export {
  INVALID_DESTINATION,
  parseLocationText,
  parseSourceText,
  type PivotPlace,
} from './sourceText';
export { PIVOT_STYLE_NAMES, pivotStyleOverlay } from './styles';
export { CreatePivotDialog, type CreatePivotChoice } from './ui/CreatePivotDialog';
export { FieldSettingsDialog } from './ui/FieldSettingsDialog';
export { GroupingDialog } from './ui/GroupingDialog';
export { PivotFieldsPane } from './ui/PivotFieldsPane';
export {
  CreatePivotHost,
  FieldSettingsHost,
  PivotFieldsHost,
  PivotOptionsHost,
  RecommendedPivotsHost,
  ValueFieldSettingsHost,
} from './ui/PivotHosts';
export { PivotAnalyze } from './ui/PivotAnalyzeTab';
export { RefreshAllButton } from './ui/RefreshAllButton';
export { PivotDesign } from './ui/PivotDesignTab';
export { PivotTableButton, RecommendedPivotsButton } from './ui/PivotTableButtons';
export { PivotButtons } from './ui/PivotButtons';
export { PivotFilterMenu } from './ui/PivotFilterMenu';
export { PivotOptionsDialog, type PivotOptionsChange } from './ui/PivotOptionsDialog';
export { RecommendedPivotsDialog } from './ui/RecommendedPivotsDialog';
export { ValueFieldSettingsDialog } from './ui/ValueFieldSettingsDialog';
export { pivotXlsx } from './xlsx/pivotXlsx';
