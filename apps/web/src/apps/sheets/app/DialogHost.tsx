import { useCallback, type ComponentType } from 'react';

import { EVALUATE_FORMULA, EvaluateFormula } from '../features/auditing';
import { DELETE_CELLS, INSERT_CELLS } from '../features/cells/cells';
import { DeleteCells, InsertCells } from '../features/cells/CellsDialogs';
import { PageSetupDialog } from '../features/pageSetup';
import { PAGE_SETUP } from '../shared/store/pageSetup';
import { PASTE_SPECIAL } from '../features/clipboard/clipboardGrid';
import { PasteSpecial } from '../features/clipboard/PasteSpecial';
import {
  CF_MANAGE,
  CF_NEW_RULE,
  CF_QUICK_RULE,
  CfManagerHost,
  CfNewRuleHost,
  CfQuickRuleHost,
} from '../features/conditionalFormatting';
import { FormulaProblem } from '../features/editing/FormulaProblem';
import { SERIES_DIALOG } from '../features/fill/fill';
import { SeriesDialog } from '../features/fill/SeriesDialog';
import { FIND_DIALOG, GO_TO_DIALOG, GO_TO_SPECIAL } from '../features/find/find';
import { FindReplaceDialog } from '../features/find/FindReplaceDialog';
import { GoToDialog, GoToSpecialDialog } from '../features/find/GoToDialogs';
import { FunctionArguments } from '../features/functions/FunctionArguments';
import { InsertFunction } from '../features/functions/InsertFunction';
import { CreateFromSelection } from '../features/names/CreateFromSelection';
import { CREATE_NAMES, NAME_MANAGER, NEW_NAME } from '../features/names/nameDialogs';
import { NewName } from '../features/names/NameEditor';
import { NameManager } from '../features/names/NameManager';
import { PasteName } from '../features/names/PasteName';
import { INVALID_REFERENCE } from '../features/formulaBar/NameBox';
import { InvalidReference } from '../features/formulaBar/InvalidReference';
import { FORMAT_CELLS } from '../features/format/cells/formatCells';
import { FormatCellsDialog } from '../features/format/cells/FormatCellsDialog';
import {
  DUPLICATES_EXPAND,
  DuplicatesExpandHost,
  REMOVE_DUPLICATES,
  RemoveDuplicatesHost,
  TEXT_REPLACE,
  TEXT_TO_COLUMNS,
  TextReplaceHost,
  TextToColumnsHost,
} from '../features/datatools';
import { MERGE_WARNING } from '../features/format/merge';
import {
  DATA_VALIDATION,
  DataValidationHost,
  VALIDATION_ALERT,
  VALIDATION_QUESTION,
  ValidationAlertHost,
  ValidationQuestionHost,
} from '../features/validation';
import { MergeWarning } from '../features/format/MergeWarning';
import {
  ADVANCED_FILTER,
  AdvancedFilterHost,
  CUSTOM_FILTER,
  CustomFilterHost,
  FILTER_MENU,
  TOP10_FILTER,
  Top10FilterHost,
} from '../features/filter';
import {
  OUTLINE_GROUP,
  OUTLINE_SETTINGS,
  OutlineGroupHost,
  OutlineSettingsHost,
  SUBTOTAL_DIALOG,
  SubtotalHost,
} from '../features/outline';
import { LINK_DIALOG, LinkDialog } from '../features/links';
import {
  CreatePivotHost,
  FieldSettingsHost,
  PIVOT_CREATE,
  PIVOT_FIELD_SETTINGS,
  PIVOT_OPTIONS,
  PIVOT_RECOMMENDED,
  PIVOT_VALUE_SETTINGS,
  PivotOptionsHost,
  RecommendedPivotsHost,
  ValueFieldSettingsHost,
} from '../features/pivot';
import {
  CHANGE_CHART_TYPE,
  ChangeChartTypeHost,
  INSERT_CHART,
  InsertChartHost,
  SELECT_CHART_DATA,
  SelectDataHost,
} from '../features/charts';
import { SORT_DIALOG, SORT_WARNING, SortHost, SortWarningHost } from '../features/sort';
import { MoveOrCopy, SheetNameProblem, UnhideSheet } from '../features/sheetTabs/SheetDialogs';
import {
  COLUMN_WIDTH,
  ColumnWidth,
  ROW_HEIGHT,
  RowHeight,
  STANDARD_WIDTH,
  StandardWidth,
} from '../features/sizing/SizeDialogs';
import { MOVE_OR_COPY, SHEET_NAME_PROBLEM, UNHIDE_SHEET } from '../features/sheetTabs/tabMenu';
import { CREATE_TABLE, CreateTableHost } from '../features/tables';
import { ZOOM_DIALOG, ZoomDialog } from '../features/status/ZoomDialog';
import { GOAL_SEEK } from '../features/whatIf/commands';
import { GoalSeekHost } from '../features/whatIf/GoalSeekDialogs';
import { DATA_TABLE } from '../features/whatIf/dataTableCommands';
import { DataTableHost } from '../features/whatIf/DataTableDialog';
import { SCENARIO_MANAGER } from '../features/whatIf/scenarioCommands';
import { ScenarioManagerHost } from '../features/whatIf/ScenarioManager';
import {
  ALLOW_EDIT_RANGES,
  AllowEditRangesHost,
  PROTECT_SHEET,
  PROTECT_WORKBOOK,
  ProtectSheetHost,
  ProtectWorkbookHost,
  UnlockRangeHost,
  UNPROTECT_SHEET,
  UNPROTECT_WORKBOOK,
  UnprotectSheetHost,
  UnprotectWorkbookHost,
} from '../features/protection';
import { ALERT } from '../shared/store/alert';
import { FORMULA_PROBLEM } from '../shared/store/editKeys';
import { UNLOCK_RANGE } from '../shared/store/guard';
import { FUNCTION_ARGUMENTS, INSERT_FUNCTION, PASTE_NAME } from '../shared/store/formulaInsert';
import { useSheets, useSheetsStore } from '../shared/store/store';

import { Alert } from './Alert';
import { FilterMenuHost } from './FilterMenuHost';

/**
 * Every dialog a feature can open, by the name it opens it with through
 * `store.openDialog(name)`. A feature exports the name and the component;
 * they meet only here.
 */
const DIALOGS: Record<string, ComponentType<{ onClose: () => void }>> = {
  [CF_QUICK_RULE]: CfQuickRuleHost,
  [CF_NEW_RULE]: CfNewRuleHost,
  [CF_MANAGE]: CfManagerHost,
  [FORMULA_PROBLEM]: FormulaProblem,
  [INVALID_REFERENCE]: InvalidReference,
  [MOVE_OR_COPY]: MoveOrCopy,
  [UNHIDE_SHEET]: UnhideSheet,
  [SHEET_NAME_PROBLEM]: SheetNameProblem,
  [ZOOM_DIALOG]: ZoomDialog,
  [PAGE_SETUP]: PageSetupDialog,
  [COLUMN_WIDTH]: ColumnWidth,
  [ROW_HEIGHT]: RowHeight,
  [STANDARD_WIDTH]: StandardWidth,
  [EVALUATE_FORMULA]: EvaluateFormula,
  [MERGE_WARNING]: MergeWarning,
  [ALERT]: Alert,
  [GOAL_SEEK]: GoalSeekHost,
  [DATA_TABLE]: DataTableHost,
  [SCENARIO_MANAGER]: ScenarioManagerHost,
  [PASTE_SPECIAL]: PasteSpecial,
  [INSERT_CELLS]: InsertCells,
  [DELETE_CELLS]: DeleteCells,
  [SERIES_DIALOG]: SeriesDialog,
  [FIND_DIALOG]: FindReplaceDialog,
  [GO_TO_DIALOG]: GoToDialog,
  [GO_TO_SPECIAL]: GoToSpecialDialog,
  [FORMAT_CELLS]: FormatCellsDialog,
  [INSERT_FUNCTION]: InsertFunction,
  [FUNCTION_ARGUMENTS]: FunctionArguments,
  [NAME_MANAGER]: NameManager,
  [NEW_NAME]: NewName,
  [CREATE_NAMES]: CreateFromSelection,
  [PASTE_NAME]: PasteName,
  [SORT_DIALOG]: SortHost,
  [SORT_WARNING]: SortWarningHost,
  [FILTER_MENU]: FilterMenuHost,
  [CUSTOM_FILTER]: CustomFilterHost,
  [TOP10_FILTER]: Top10FilterHost,
  [ADVANCED_FILTER]: AdvancedFilterHost,
  [REMOVE_DUPLICATES]: RemoveDuplicatesHost,
  [DUPLICATES_EXPAND]: DuplicatesExpandHost,
  [TEXT_TO_COLUMNS]: TextToColumnsHost,
  [TEXT_REPLACE]: TextReplaceHost,
  [DATA_VALIDATION]: DataValidationHost,
  [VALIDATION_QUESTION]: ValidationQuestionHost,
  [VALIDATION_ALERT]: ValidationAlertHost,
  [CREATE_TABLE]: CreateTableHost,
  [OUTLINE_GROUP]: OutlineGroupHost,
  [PIVOT_CREATE]: CreatePivotHost,
  [PIVOT_RECOMMENDED]: RecommendedPivotsHost,
  [PIVOT_FIELD_SETTINGS]: FieldSettingsHost,
  [PIVOT_VALUE_SETTINGS]: ValueFieldSettingsHost,
  [PIVOT_OPTIONS]: PivotOptionsHost,
  [OUTLINE_SETTINGS]: OutlineSettingsHost,
  [SUBTOTAL_DIALOG]: SubtotalHost,
  [INSERT_CHART]: InsertChartHost,
  [CHANGE_CHART_TYPE]: ChangeChartTypeHost,
  [SELECT_CHART_DATA]: SelectDataHost,
  [PROTECT_SHEET]: ProtectSheetHost,
  [UNPROTECT_SHEET]: UnprotectSheetHost,
  [PROTECT_WORKBOOK]: ProtectWorkbookHost,
  [UNPROTECT_WORKBOOK]: UnprotectWorkbookHost,
  [UNLOCK_RANGE]: UnlockRangeHost,
  [ALLOW_EDIT_RANGES]: AllowEditRangesHost,
  [LINK_DIALOG]: LinkDialog,
};

/** Shows the dialog the store names, and hands the sheet back the keyboard after. */
export function DialogHost() {
  const store = useSheetsStore();
  const name = useSheets((state) => state.dialog);
  const shown = useSheets((state) => state.dialogShown);
  const close = useCallback(() => {
    store.getState().set({ dialog: null, dialogTarget: null });
    store.getState().focus();
  }, [store]);
  const Shown = name ? DIALOGS[name] : undefined;
  // A modeless dialog opened again while it shows starts afresh, from the new selection.
  return Shown ? <Shown key={`${name}-${String(shown)}`} onClose={close} /> : null;
}
