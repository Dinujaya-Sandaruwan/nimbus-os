import { useSessionStore } from '@/stores/session';

import type { Scenario, ScenarioSet } from '../../shared/model/whatIf';
import type { SheetsStore } from '../../shared/store/store';
import { sheetOf } from '../../shared/store/tx';

export const SCENARIO_MANAGER = 'scenarioManager';

/** Who Scenario Manager says added or changed a scenario. */
export const scenarioUser = (): string => useSessionStore.getState().displayName;

/** The sheet's scenarios, none when it has none. */
export function scenariosOf(store: SheetsStore, sheetId: number): ScenarioSet {
  return sheetOf(store.getState().engine.workbook, sheetId).scenarios ?? { scenarios: [] };
}

/** Puts in the sheet's list of scenarios, as one undoable step. */
export function setScenarios(
  store: SheetsStore,
  sheetId: number,
  label: string,
  scenarios: Scenario[],
): void {
  const { show, ...set } = scenariosOf(store, sheetId);
  const kept = show !== undefined && show < scenarios.length ? { show } : {};
  store
    .getState()
    .transact(label, (tx) =>
      tx.updateSheet(sheetId, { scenarios: { ...set, ...kept, scenarios } }),
    );
}

/** Show: the scenario's values go into its changing cells, as typing them would. */
export function showScenario(store: SheetsStore, sheetId: number, index: number): void {
  const set = scenariosOf(store, sheetId);
  const scenario = set.scenarios[index];
  if (!scenario) return;
  store.getState().transact('Show Scenario', (tx) => {
    for (const cell of scenario.cells) tx.enter(sheetId, cell.row, cell.col, cell.value);
    tx.updateSheet(sheetId, { scenarios: { ...set, current: index, show: index } });
  });
}
