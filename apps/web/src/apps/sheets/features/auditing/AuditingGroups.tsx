import {
  ArrowLeftToLine,
  ArrowRightFromLine,
  Calculator,
  Eraser,
  ListChecks,
  RefreshCw,
  Sheet,
  SquareFunction,
  TriangleAlert,
} from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup, Rows } from '@/components/office/RibbonGroup';

import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';

import {
  calculateNow,
  calculateSheet,
  nextError,
  removeArrows,
  setCalculationMode,
  toggleShowFormulas,
  traceDependents,
  tracePrecedents,
  useArrows,
} from './commands';
import { EVALUATE_FORMULA } from './EvaluateFormula';

/** Formulas > Formula Auditing. */
export function AuditingGroup() {
  const store = useSheetsStore();
  const showing = useSheets((state) => activeSheetOf(state).showFormulas === true);
  useSheets((state) => state.revision);
  const arrows = useArrows(store);
  return (
    <RibbonGroup label="Formula Auditing">
      <Rows>
        <RibbonButton
          label="Trace Precedents"
          showLabel
          icon={<ArrowRightFromLine size={14} />}
          tip="Draw arrows from the cells the selected cell's formula reads. Click again to go a level further."
          onClick={() => tracePrecedents(store)}
        />
        <RibbonButton
          label="Trace Dependents"
          showLabel
          icon={<ArrowLeftToLine size={14} />}
          tip="Draw arrows to the formulas that read the selected cell. Click again to go a level further."
          onClick={() => traceDependents(store)}
        />
        <RibbonButton
          label="Remove Arrows"
          showLabel
          icon={<Eraser size={14} />}
          disabled={arrows.length === 0}
          tip="Take away the arrows drawn by Trace Precedents and Trace Dependents."
          onClick={() => removeArrows(store)}
        />
      </Rows>
      <Rows>
        <RibbonButton
          label="Show Formulas"
          showLabel
          icon={<SquareFunction size={14} />}
          pressed={showing}
          keys="Mod-`"
          tip="Show each cell's formula instead of its result."
          onClick={() => toggleShowFormulas(store)}
        />
        <RibbonButton
          label="Error Checking"
          showLabel
          icon={<TriangleAlert size={14} />}
          tip="Go to the next cell on this sheet with an error."
          onClick={() => nextError(store)}
        />
        <RibbonButton
          label="Evaluate Formula"
          showLabel
          icon={<ListChecks size={14} />}
          tip="See the selected cell's formula worked out a step at a time."
          onClick={() => store.getState().openDialog(EVALUATE_FORMULA)}
        />
      </Rows>
    </RibbonGroup>
  );
}

/** Formulas > Calculation. */
export function CalculationGroup() {
  const store = useSheetsStore();
  const mode = useSheets((state) => state.engine.workbook.calc.mode);
  useSheets((state) => state.revision);
  return (
    <RibbonGroup label="Calculation">
      <RibbonButton
        label="Calculation Options"
        size="large"
        icon={<Calculator size={22} />}
        tip="Choose whether formulas work themselves out as you type, or only when you ask."
        menu={() => [
          {
            label: 'Automatic',
            checked: mode === 'auto',
            onSelect: () => setCalculationMode(store, 'auto'),
          },
          {
            label: 'Manual',
            checked: mode === 'manual',
            onSelect: () => setCalculationMode(store, 'manual'),
          },
        ]}
      />
      <Rows>
        <RibbonButton
          label="Calculate Now"
          showLabel
          icon={<RefreshCw size={14} />}
          keys="F9"
          tip="Work out every formula in the workbook now."
          onClick={() => calculateNow(store)}
        />
        <RibbonButton
          label="Calculate Sheet"
          showLabel
          icon={<Sheet size={14} />}
          keys="Shift-F9"
          tip="Work out the formulas on this sheet now."
          onClick={() => calculateSheet(store)}
        />
      </Rows>
    </RibbonGroup>
  );
}
