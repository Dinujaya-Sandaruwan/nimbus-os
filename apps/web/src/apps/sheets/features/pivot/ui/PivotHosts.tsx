import { useState } from 'react';

import { showAlert } from '../../../shared/store/alert';
import { activeSheetOf, useSheets, useSheetsStore } from '../../../shared/store/store';
import { setPivotOptions } from '../analyze';
import { createPivot, proposedSource, selectedPivot, updatePivot } from '../commands';
import { setDataField } from '../definition';
import {
  draftPivot,
  insertRecommendedPivot,
  PIVOT_FIELD_SETTINGS,
  PIVOT_VALUE_SETTINGS,
  tableNames,
} from '../insert';

import { CreatePivotDialog } from './CreatePivotDialog';
import { FieldSettingsDialog } from './FieldSettingsDialog';
import { PivotFieldsPane } from './PivotFieldsPane';
import { PivotOptionsDialog } from './PivotOptionsDialog';
import { RecommendedPivotsDialog } from './RecommendedPivotsDialog';
import { ValueFieldSettingsDialog } from './ValueFieldSettingsDialog';

/** Insert > PivotTable: the source and place, then an empty table and its Fields pane. */
export function CreatePivotHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const [initial] = useState(() => {
    const state = store.getState();
    return {
      source: proposedSource(state),
      sheet: activeSheetOf(state).name,
      tables: tableNames(store),
    };
  });
  return (
    <CreatePivotDialog
      {...initial}
      onCreate={({ source, place }) => {
        const error = createPivot(store, source, place);
        if (!error) onClose();
        return error;
      }}
      onCancel={onClose}
    />
  );
}

/** Insert > Recommended PivotTables: a layout picked from the selection's data, or a blank one. */
export function RecommendedPivotsHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const [draft] = useState(() => draftPivot(store));
  if ('error' in draft) return null;
  const insert = (table: typeof draft.made.table) => {
    onClose();
    const error = insertRecommendedPivot(store, draft.source, table);
    if (error) showAlert(store, error);
  };
  return (
    <RecommendedPivotsDialog
      cache={draft.made.cache}
      table={draft.made.table}
      dateSystem={store.getState().engine.workbook.date1904 ? 1904 : 1900}
      onOk={insert}
      onBlank={() => insert(draft.made.table)}
      onCancel={onClose}
    />
  );
}

/** The PivotTable at the active cell, kept as it was when a dialog opened. */
function usePivotAtOpen() {
  const store = useSheetsStore();
  const [hit] = useState(() => selectedPivot(store.getState()));
  const target = useSheets((state) => Number(state.dialogTarget));
  return { store, hit, target };
}

/** Field Settings… for a row, column or filter field of the table at the active cell. */
export function FieldSettingsHost({ onClose }: { onClose: () => void }) {
  const { store, hit, target } = usePivotAtOpen();
  if (!hit) return null;
  return (
    <FieldSettingsDialog
      cache={hit.cache}
      table={hit.table}
      field={target}
      onOk={(options) => {
        onClose();
        const fields = hit.table.fields.map((each, index) => (index === target ? options : each));
        const error = updatePivot(
          store,
          hit.sheetId,
          hit.index,
          { ...hit.table, fields },
          'Field Settings',
        );
        if (error) showAlert(store, error);
      }}
      onCancel={onClose}
    />
  );
}

/** Value Field Settings… for a value field of the table at the active cell. */
export function ValueFieldSettingsHost({ onClose }: { onClose: () => void }) {
  const { store, hit, target } = usePivotAtOpen();
  if (!hit) return null;
  return (
    <ValueFieldSettingsDialog
      cache={hit.cache}
      table={hit.table}
      index={target}
      onOk={(changes) => {
        onClose();
        const table = setDataField(hit.cache, hit.table, target, changes);
        const error = updatePivot(store, hit.sheetId, hit.index, table, 'Value Field Settings');
        if (error) showAlert(store, error);
      }}
      onCancel={onClose}
    />
  );
}

/**
 * The PivotTable Fields pane for the table at the active cell; it steps
 * aside while the active cell is outside every table, as Excel's does.
 */
export function PivotFieldsHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  useSheets((state) => state.revision);
  useSheets((state) => state.activeSheet);
  useSheets((state) => state.selection);
  const hit = selectedPivot(store.getState());
  if (!hit) return null;
  const open = (name: string, index: number) => store.getState().openDialog(name, String(index));
  return (
    <PivotFieldsPane
      cache={hit.cache}
      table={hit.table}
      onChange={(table) => {
        const error = updatePivot(store, hit.sheetId, hit.index, table);
        if (error) showAlert(store, error);
      }}
      onFieldSettings={(field) => open(PIVOT_FIELD_SETTINGS, field)}
      onValueFieldSettings={(index) => open(PIVOT_VALUE_SETTINGS, index)}
      onClose={onClose}
    />
  );
}

/** PivotTable Analyze > Options for the table at the active cell; it stays open on a refused name. */
export function PivotOptionsHost({ onClose }: { onClose: () => void }) {
  const { store, hit } = usePivotAtOpen();
  if (!hit) return null;
  return (
    <PivotOptionsDialog
      table={hit.table}
      onOk={(change) => {
        const problem = setPivotOptions(store, hit, change);
        if (!problem) onClose();
        return problem;
      }}
      onCancel={onClose}
    />
  );
}
