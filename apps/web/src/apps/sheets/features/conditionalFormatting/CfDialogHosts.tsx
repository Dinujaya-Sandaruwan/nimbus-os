import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';

import { addRuleToSheet, quickKindOf, ruleKindOf, setRules } from './cfCommands';
import { QuickRuleDialog } from './components/QuickRuleDialog';
import { RulesManager } from './components/RulesManager';
import { RuleDialog } from './components/rule/RuleDialog';

/**
 * The Conditional Formatting dialogs as the dialog host shows them: each
 * reads the selection and the active sheet's rules from the store and
 * writes back through it.
 */

/** Greater Than..., Top 10..., and the other quick rules. */
export function CfQuickRuleHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const kind = useSheets((state) => quickKindOf(state.dialogTarget));
  const ranges = useSheets((state) => state.selection.ranges);
  const theme = useSheets((state) => state.engine.workbook.theme);
  if (!kind) return null;
  return (
    <QuickRuleDialog
      kind={kind}
      ranges={ranges}
      theme={theme}
      onApply={(rule) => {
        addRuleToSheet(store, rule);
        onClose();
      }}
      onCancel={onClose}
    />
  );
}

/** New Formatting Rule. */
export function CfNewRuleHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const startKind = useSheets((state) => ruleKindOf(state.dialogTarget));
  const ranges = useSheets((state) => state.selection.ranges);
  const theme = useSheets((state) => state.engine.workbook.theme);
  return (
    <RuleDialog
      ranges={ranges}
      theme={theme}
      {...(startKind ? { startKind } : {})}
      onOk={(rule) => {
        addRuleToSheet(store, rule);
        onClose();
      }}
      onCancel={onClose}
    />
  );
}

/** Conditional Formatting Rules Manager. */
export function CfManagerHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const rules = useSheets((state) => activeSheetOf(state).conditionalFormats);
  const ranges = useSheets((state) => state.selection.ranges);
  const theme = useSheets((state) => state.engine.workbook.theme);
  return (
    <RulesManager
      rules={rules}
      selection={ranges}
      theme={theme}
      onApply={(next) => {
        setRules(store, 'Conditional Formatting', next);
      }}
      onClose={onClose}
    />
  );
}
