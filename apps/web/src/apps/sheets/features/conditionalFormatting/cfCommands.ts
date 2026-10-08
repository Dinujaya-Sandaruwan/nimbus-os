import type { CfRule } from '../../shared/model/conditionalFormat';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

import { galleryRule, type CfMenuAction } from './logic/menuActions';
import { QUICK_DIALOGS, type QuickKind } from './logic/quick';
import type { RuleKind } from './logic/ruleKinds';
import { addRule, clearRulesIn } from './logic/rules';

/**
 * Home > Conditional Formatting's commands on the store: the gallery's
 * picks, the dialogs its other entries open, and the rule list they edit.
 */

/** Highlight Cells and Top/Bottom Rules' dialogs; the target names the QuickKind. */
export const CF_QUICK_RULE = 'cfQuickRule';
/** New Formatting Rule; the target names the RuleKind it starts on. */
export const CF_NEW_RULE = 'cfNewRule';
/** Conditional Formatting Rules Manager. */
export const CF_MANAGE = 'cfManage';

/** The QuickKind a CF_QUICK_RULE dialog was opened for. */
export function quickKindOf(target: string | null): QuickKind | undefined {
  return target !== null && target in QUICK_DIALOGS ? (target as QuickKind) : undefined;
}

const RULE_KINDS = new Set<string>([
  'values',
  'contains',
  'topBottom',
  'average',
  'uniqueDup',
  'formula',
]);

/** The RuleKind a CF_NEW_RULE dialog starts on. */
export function ruleKindOf(target: string | null): RuleKind | undefined {
  return target !== null && RULE_KINDS.has(target) ? (target as RuleKind) : undefined;
}

/** Replaces the active sheet's rules, undoably. */
export function setRules(store: SheetsStore, label: string, rules: CfRule[]): void {
  const state = store.getState();
  const sheetId = activeSheetOf(state).id;
  state.transact(label, (tx) => {
    tx.updateSheet(sheetId, { conditionalFormats: rules });
  });
}

/** Adds a rule over the active sheet's others, undoably. */
export function addRuleToSheet(store: SheetsStore, rule: CfRule): void {
  setRules(store, 'Conditional Formatting', addRule(activeSheetOf(store.getState()).conditionalFormats, rule));
}

/** Does what a Conditional Formatting menu entry says. */
export function pickCfAction(store: SheetsStore, action: CfMenuAction): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const ranges = state.selection.ranges;
  switch (action.kind) {
    case 'quick':
      state.openDialog(CF_QUICK_RULE, action.quick);
      return;
    case 'moreRules':
      state.openDialog(CF_NEW_RULE, action.ruleType === 'cellValue' ? 'contains' : action.ruleType);
      return;
    case 'newRule':
      state.openDialog(CF_NEW_RULE);
      return;
    case 'manage':
      state.openDialog(CF_MANAGE);
      return;
    case 'clear':
      setRules(
        store,
        'Clear Rules',
        action.scope === 'sheet' ? [] : clearRulesIn(sheet.conditionalFormats, ranges),
      );
      return;
    default: {
      const rule = galleryRule(action, ranges);
      if (rule) addRuleToSheet(store, rule);
    }
  }
}
