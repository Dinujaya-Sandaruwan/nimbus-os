import {
  Eraser,
  LayoutList,
  ListTree,
  LoaderCircle,
  PanelRight,
  RefreshCw,
  Settings2,
  SlidersHorizontal,
  SquarePlus,
} from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';

import { showAlert } from '../../../shared/store/alert';
import { useSheets, useSheetsStore } from '../../../shared/store/store';
import { useBusy } from '../../../shared/ui/useBusy';
import {
  activePivotCell,
  clearActivePivot,
  openActiveFieldSettings,
  PIVOT_OPTIONS,
  refreshActivePivot,
  refreshAllPivots,
  setPivotOptions,
  toggleFieldList,
  togglePivotOption,
} from '../analyze';
import { PIVOT_FIELDS_PANE } from '../commands';
import { fieldName } from '../definition';

import styles from './PivotAnalyzeTab.module.css';

/** An icon that turns into a spinner, after a moment, while its button's work runs. */
function BusyIcon({ busy, children }: { busy: boolean; children: ReactNode }) {
  if (!busy) return children;
  return (
    <span className={styles.busy} role="status" aria-label="Working">
      <span className={styles.idle}>{children}</span>
      <LoaderCircle className={styles.spinner} size={22} />
    </span>
  );
}

/** PivotTable Name: renames the table on Enter or on leaving the box. */
function PivotNameField({ name, onRename }: { name: string; onRename: (name: string) => void }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    setDraft(null);
    if (draft.trim() !== name) onRename(draft);
  };
  return (
    <div className={styles.field}>
      <label htmlFor={id}>PivotTable Name:</label>
      <input
        id={id}
        className={styles.input}
        value={draft ?? name}
        spellCheck={false}
        onChange={(event) => setDraft(event.target.value)}
        onFocus={(event) => event.target.select()}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
          else if (event.key === 'Escape') setDraft(null);
        }}
      />
    </div>
  );
}

/**
 * The contextual PivotTable Analyze tab, on the table at the active cell:
 * its name and Options, the active field's settings, Refresh, Clear All
 * and the Show group's Field List, +/- Buttons and Field Headers.
 */
export function PivotAnalyze() {
  const store = useSheetsStore();
  useSheets((state) => state.revision);
  useSheets((state) => state.selection);
  const pane = useSheets((state) => state.pane);
  const [refreshing, refresh] = useBusy();
  const [clearing, clear] = useBusy();
  const active = activePivotCell(store);
  if (!active) return null;
  const { hit, cell } = active;
  const { table, cache } = hit;
  const field = cell?.field ?? cell?.dropdown?.field;
  const activeField =
    cell?.data !== undefined
      ? (table.data[cell.data]?.name ?? '')
      : field !== undefined
        ? fieldName(cache, table, field)
        : '';
  const rename = (name: string) => {
    const { options, rowGrandTotals, colGrandTotals } = table;
    const problem = setPivotOptions(store, hit, { name, options, rowGrandTotals, colGrandTotals });
    if (problem) showAlert(store, problem);
  };

  return (
    <>
      <RibbonGroup label="PivotTable">
        <Rows>
          <Row>
            <PivotNameField
              key={`${hit.sheetId}:${hit.index}`}
              name={table.name}
              onRename={rename}
            />
          </Row>
          <Row>
            <RibbonButton
              label="Options"
              icon={<Settings2 size={14} />}
              showLabel
              tip="Show the PivotTable Options dialog box."
              onClick={() => store.getState().openDialog(PIVOT_OPTIONS)}
            />
          </Row>
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Active Field">
        <Rows>
          <Row>
            <div className={styles.field}>
              <span>Active Field:</span>
              <output className={styles.input} aria-label="Active Field">
                {activeField}
              </output>
            </div>
          </Row>
          <Row>
            <RibbonButton
              label="Field Settings"
              icon={<SlidersHorizontal size={14} />}
              showLabel
              disabled={!activeField}
              tip="Show the Field Settings dialog box for the active field."
              onClick={() => openActiveFieldSettings(store)}
            />
          </Row>
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Data">
        <RibbonButton
          label="Refresh"
          icon={
            <BusyIcon busy={refreshing}>
              <RefreshCw size={22} />
            </BusyIcon>
          }
          size="large"
          split
          disabled={refreshing}
          tip="Get the latest data by refreshing the source of this PivotTable."
          onClick={() => refresh(() => refreshActivePivot(store))}
          menu={() => [
            { label: 'Refresh', onSelect: () => refresh(() => refreshActivePivot(store)) },
            { label: 'Refresh All', onSelect: () => refresh(() => refreshAllPivots(store)) },
          ]}
        />
      </RibbonGroup>
      <RibbonGroup label="Actions">
        <RibbonButton
          label="Clear"
          icon={
            <BusyIcon busy={clearing}>
              <Eraser size={22} />
            </BusyIcon>
          }
          size="large"
          disabled={clearing}
          tip="Remove fields, formatting and filters."
          menu={() => [
            { label: 'Clear All', onSelect: () => clear(() => clearActivePivot(store)) },
          ]}
        />
      </RibbonGroup>
      <RibbonGroup label="Show">
        <RibbonButton
          label="Field List"
          icon={<PanelRight size={22} />}
          size="large"
          pressed={pane === PIVOT_FIELDS_PANE}
          tip="Show or hide the Field List."
          onClick={() => toggleFieldList(store)}
        />
        <Rows>
          <RibbonButton
            label="+/- Buttons"
            icon={<SquarePlus size={14} />}
            showLabel
            pressed={table.options.showDrill}
            tip="Show or hide the expand and collapse buttons."
            onClick={() => togglePivotOption(store, 'showDrill')}
          />
          <RibbonButton
            label="Field Headers"
            icon={<LayoutList size={14} />}
            showLabel
            pressed={table.options.showHeaders}
            tip="Show or hide the field headers for rows and columns."
            onClick={() => togglePivotOption(store, 'showHeaders')}
          />
          <RibbonButton
            label="Fields, Items & Sets"
            icon={<ListTree size={14} />}
            showLabel
            disabled
          />
        </Rows>
      </RibbonGroup>
    </>
  );
}
