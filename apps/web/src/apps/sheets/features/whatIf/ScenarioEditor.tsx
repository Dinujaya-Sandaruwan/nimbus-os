import { useId, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Check, Field, Section } from '@/components/office/DialogFields';
import dialog from '@/components/office/Dialog.module.css';

import { formatRangeList } from '../../shared/model/rangeList';
import type { CellRef } from '../../shared/model/address';
import type { Scenario } from '../../shared/model/whatIf';
import { useSheetsStore } from '../../shared/store/store';
import { useSelectionRef } from '../../shared/store/useSelectionRef';

import { cellRefOf } from './commands';
import { scenarioUser } from './scenarioCommands';
import {
  changingCellsText,
  createdComment,
  modifiedComment,
  NAME_TAKEN,
  readChangingCells,
  scenarioText,
} from './scenarios';
import styles from './Scenarios.module.css';

/**
 * Scenario Values: a box for each changing cell, holding the value the
 * scenario gives it (the cell's own, for a new one).
 */
function ScenarioValues({
  sheetId,
  cells,
  initial,
  onDone,
  onCancel,
}: {
  sheetId: number;
  cells: readonly CellRef[];
  initial: readonly string[] | undefined;
  onDone: (values: string[]) => void;
  onCancel: () => void;
}) {
  const store = useSheetsStore();
  const id = useId();
  const [values, setValues] = useState(() =>
    initial
      ? [...initial]
      : cells.map(({ row, col }) =>
          scenarioText(store.getState().engine.getValue(sheetId, row, col)),
        ),
  );
  return (
    <Dialog title="Scenario Values" width={300} onOk={() => onDone(values)} onCancel={onCancel}>
      <p className={styles.caption}>Enter values for each of the changing cells.</p>
      <div className={styles.values}>
        {cells.map((cell, index) => (
          <Field
            key={`${String(cell.row)},${String(cell.col)}`}
            label={`${String(index + 1)}: ${changingCellsText([cell])}`}
            htmlFor={`${id}-${String(index)}`}
          >
            <input
              id={`${id}-${String(index)}`}
              className={dialog.input}
              value={values[index] ?? ''}
              data-autofocus={index === 0 || undefined}
              onChange={(event) =>
                setValues(values.map((each, at) => (at === index ? event.target.value : each)))
              }
            />
          </Field>
        ))}
      </div>
    </Dialog>
  );
}

/**
 * Add Scenario and Edit Scenario: the name, the changing cells (the
 * selection, for a new one; selecting cells while the box has the
 * keyboard writes them in), a comment, and Protection; then Scenario
 * Values. `onSave` gets the scenario made.
 */
export function ScenarioEditor({
  sheetId,
  editing,
  taken,
  onSave,
  onClose,
}: {
  sheetId: number;
  editing: Scenario | undefined;
  /** Names of the sheet's other scenarios, in capitals. */
  taken: ReadonlySet<string>;
  onSave: (scenario: Scenario) => void;
  onClose: () => void;
}) {
  const store = useSheetsStore();
  const id = useId();
  const [name, setName] = useState(editing?.name ?? '');
  const [changing, setChanging] = useState(() =>
    editing
      ? changingCellsText(editing.cells)
      : formatRangeList(store.getState().selection.ranges).slice(1),
  );
  const [comment, setComment] = useState(() =>
    editing
      ? modifiedComment(editing.comment ?? '', scenarioUser(), new Date())
      : createdComment(scenarioUser(), new Date()),
  );
  const [locked, setLocked] = useState(editing?.locked ?? true);
  const [hidden, setHidden] = useState(editing?.hidden ?? false);
  const [pointing, setPointing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [cells, setCells] = useState<CellRef[] | null>(null);
  useSelectionRef(pointing && cells === null, setChanging, (state) => cellRefOf(state, sheetId));

  if (cells) {
    // The values it had, when the cells are the same ones.
    const same =
      editing?.cells.length === cells.length &&
      editing.cells.every((cell, at) => cell.row === cells[at]?.row && cell.col === cells[at].col);
    return (
      <ScenarioValues
        sheetId={sheetId}
        cells={cells}
        initial={same ? editing.cells.map((cell) => cell.value) : undefined}
        onCancel={onClose}
        onDone={(values) => {
          onSave({
            name: name.trim(),
            cells: cells.map((cell, at) => ({ ...cell, value: values[at] ?? '' })),
            ...(comment.trim() && { comment }),
            ...(editing?.user === undefined ? { user: scenarioUser() } : { user: editing.user }),
            locked,
            hidden,
          });
          onClose();
        }}
      />
    );
  }

  const ok = () => {
    const read = taken.has(name.trim().toUpperCase()) ? NAME_TAKEN : readChangingCells(changing);
    if (typeof read === 'string') setProblem(read);
    else setCells(read);
  };

  return (
    <Dialog
      title={editing ? 'Edit Scenario' : 'Add Scenario'}
      width={380}
      onOk={() => {
        if (name.trim()) ok();
      }}
      onCancel={onClose}
      modeless
    >
      <Field label="Scenario name:" htmlFor={`${id}-name`}>
        <input
          id={`${id}-name`}
          className={dialog.input}
          value={name}
          data-autofocus
          onFocus={() => setPointing(false)}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      <Field label="Changing cells:" htmlFor={`${id}-cells`}>
        <input
          id={`${id}-cells`}
          className={dialog.input}
          value={changing}
          spellCheck={false}
          onFocus={() => setPointing(true)}
          onChange={(event) => setChanging(event.target.value)}
        />
      </Field>
      <p className={styles.hint}>Ctrl+click cells to select non-adjacent changing cells.</p>
      <Field label="Comment:" htmlFor={`${id}-comment`}>
        <textarea
          id={`${id}-comment`}
          className={styles.comment}
          rows={3}
          value={comment}
          onFocus={() => setPointing(false)}
          onChange={(event) => setComment(event.target.value)}
        />
      </Field>
      <Section title="Protection">
        <Check label="Prevent changes" checked={locked} onChange={setLocked} />
        <Check label="Hide" checked={hidden} onChange={setHidden} />
      </Section>
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
    </Dialog>
  );
}
