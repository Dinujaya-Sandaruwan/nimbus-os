import { CircleHelp } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useSheetsStore } from '../../shared/store/store';

import { GOAL_SEEK } from './commands';
import { DATA_TABLE } from './dataTableCommands';
import { SCENARIO_MANAGER } from './scenarioCommands';

/** Data > Forecast's What-If Analysis: Scenario Manager, Goal Seek and Data Table. */
export function WhatIfButton() {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="What-If Analysis"
      icon={<CircleHelp size={22} />}
      size="large"
      tip="Try out different values for the formulas in the sheet."
      menu={() => [
        {
          label: 'Scenario Manager...',
          onSelect: () => store.getState().openDialog(SCENARIO_MANAGER),
        },
        { label: 'Goal Seek...', onSelect: () => store.getState().openDialog(GOAL_SEEK) },
        { label: 'Data Table...', onSelect: () => store.getState().openDialog(DATA_TABLE) },
      ]}
    />
  );
}
