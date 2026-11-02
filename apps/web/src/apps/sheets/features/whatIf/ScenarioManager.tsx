import { useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';

import type { Scenario } from '../../shared/model/whatIf';
import { useSheets, useSheetsStore } from '../../shared/store/store';
import { sheetOf } from '../../shared/store/tx';

import { ScenarioEditor } from './ScenarioEditor';
import { scenariosOf, setScenarios, showScenario } from './scenarioCommands';
import { changingCellsText, scenarioFixed, scenarioHidden } from './scenarios';
import styles from './Scenarios.module.css';

/**
 * Data > What-If Analysis > Scenario Manager, for the sheet showing when
 * it opened: its scenarios, Add, Delete and Edit, and Show, which puts a
 * scenario's values into its changing cells. Changes go in as they're
 * made, each a step Undo takes back; Close just closes.
 */
export function ScenarioManagerHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  useSheets((state) => state.revision);
  const [sheetId] = useState(() => store.getState().activeSheet);
  const sheet = sheetOf(store.getState().engine.workbook, sheetId);
  const set = scenariosOf(store, sheetId);
  /** Each scenario the list shows, by its index in the sheet's list. */
  const listed = set.scenarios
    .map((scenario, index) => ({ scenario, index }))
    .filter(({ scenario }) => !scenarioHidden(sheet, scenario));
  const [picked, setPicked] = useState<number | null>(() => listed[0]?.index ?? null);
  const [editing, setEditing] = useState<{ index: number | null } | null>(null);
  const current = picked === null ? undefined : set.scenarios[picked];
  const fixed = current !== undefined && scenarioFixed(sheet, current);

  const show = () => {
    if (picked !== null) showScenario(store, sheetId, picked);
  };
  const save = (scenario: Scenario) => {
    const index = editing?.index ?? null;
    if (index === null) {
      setScenarios(store, sheetId, 'Add Scenario', [...set.scenarios, scenario]);
      setPicked(set.scenarios.length);
    } else
      setScenarios(
        store,
        sheetId,
        'Edit Scenario',
        set.scenarios.map((each, at) => (at === index ? scenario : each)),
      );
  };
  const remove = () => {
    if (picked === null) return;
    setScenarios(
      store,
      sheetId,
      'Delete Scenario',
      set.scenarios.filter((_, at) => at !== picked),
    );
    const next =
      listed.find(({ index }) => index > picked) ?? listed.findLast(({ index }) => index < picked);
    setPicked(next ? next.index - (next.index > picked ? 1 : 0) : null);
  };
  const others = set.scenarios.filter((_, at) => at !== editing?.index);

  return (
    <>
      <Dialog
        title="Scenario Manager"
        width={440}
        onOk={show}
        onCancel={onClose}
        modeless
        buttons={
          <>
            <DialogButton primary disabled={current === undefined} onClick={show}>
              Show
            </DialogButton>
            <DialogButton onClick={onClose}>Close</DialogButton>
          </>
        }
      >
        <p className={styles.caption}>Scenarios:</p>
        <div className={styles.body}>
          <ul className={styles.list} role="listbox" aria-label="Scenarios" tabIndex={0}>
            {listed.length === 0 && (
              <li className={styles.empty}>No Scenarios defined. Choose Add to add scenarios.</li>
            )}
            {listed.map(({ scenario, index }) => (
              <li
                key={scenario.name}
                role="option"
                aria-selected={picked === index}
                onClick={() => setPicked(index)}
                onDoubleClick={() => showScenario(store, sheetId, index)}
              >
                {scenario.name}
              </li>
            ))}
          </ul>
          <div className={styles.side}>
            <DialogButton onClick={() => setEditing({ index: null })}>Add...</DialogButton>
            <DialogButton disabled={current === undefined || fixed} onClick={remove}>
              Delete
            </DialogButton>
            <DialogButton
              disabled={current === undefined || fixed}
              onClick={() => setEditing({ index: picked })}
            >
              Edit...
            </DialogButton>
            <DialogButton disabled onClick={() => undefined}>
              Merge...
            </DialogButton>
            <DialogButton disabled onClick={() => undefined}>
              Summary...
            </DialogButton>
          </div>
        </div>
        <dl className={styles.details}>
          <dt>Changing cells:</dt>
          <dd>{current ? changingCellsText(current.cells) : ''}</dd>
          <dt>Comment:</dt>
          <dd>{current?.comment ?? ''}</dd>
        </dl>
      </Dialog>
      {editing && (
        <ScenarioEditor
          sheetId={sheetId}
          editing={editing.index === null ? undefined : set.scenarios[editing.index]}
          taken={new Set(others.map((each) => each.name.toUpperCase()))}
          onSave={save}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
