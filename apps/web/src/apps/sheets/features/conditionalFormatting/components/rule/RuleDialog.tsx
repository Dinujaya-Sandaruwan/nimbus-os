import { useState, type KeyboardEvent } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import { Section, Select } from '@/components/office/DialogFields';
import type { OfficeTheme } from '@/components/office/theme';

import type { RangeRef } from '../../../../shared/model/address';
import type { CfRule } from '../../../../shared/model/conditionalFormat';
import { PendingButton } from '../../../../shared/ui/PendingButton';
import {
  defaultRule,
  kindOf,
  RULE_KINDS,
  ruleProblem,
  valueStyleOf,
  withValueStyle,
  type RuleKind,
  type ValueStyle,
} from '../../logic/ruleKinds';
import { CfFormatDialog } from '../CfFormatDialog';
import { FormatPreview } from '../FormatPreview';

import { DataBarEditor } from './DataBarEditor';
import {
  AverageEditor,
  ContainsEditor,
  FormulaEditor,
  TopBottomEditor,
  UniqueDupEditor,
} from './FormatKindEditors';
import { IconSetEditor } from './IconSetEditor';
import { NegativeAxisDialog } from './NegativeAxisDialog';
import styles from './RuleDialog.module.css';
import { ScaleEditor } from './ScaleEditor';

const VALUE_STYLES: readonly (readonly [ValueStyle, string])[] = [
  ['scale2', '2-Color Scale'],
  ['scale3', '3-Color Scale'],
  ['dataBar', 'Data Bar'],
  ['iconSet', 'Icon Sets'],
];

/**
 * New Formatting Rule, or Edit Formatting Rule when given a rule: pick a
 * rule type, describe the rule, and for the types that format cells, pick
 * the format with Format...
 */
export function RuleDialog({
  rule: initial,
  ranges,
  theme,
  startKind = 'values',
  onOk,
  onCancel,
}: {
  rule?: CfRule;
  ranges: RangeRef[];
  theme: OfficeTheme;
  /** The type a new rule starts on: More Rules... from a menu starts on its own. */
  startKind?: RuleKind;
  onOk: (rule: CfRule) => unknown;
  onCancel: () => void;
}) {
  const [rule, setRule] = useState<CfRule>(() => initial ?? defaultRule(startKind, ranges));
  const [formatting, setFormatting] = useState(false);
  const [axis, setAxis] = useState(false);
  const kind = kindOf(rule);
  const problem = ruleProblem(rule);

  const pickKind = (next: RuleKind) => {
    if (next === kind) return;
    const fresh = defaultRule(next, rule.ranges);
    setRule(
      next === 'values' ? fresh : { ...fresh, stopIfTrue: rule.stopIfTrue, format: rule.format },
    );
  };
  const ok = () => (problem === undefined ? onOk(rule) : undefined);

  const onListKey = (event: KeyboardEvent) => {
    const at = RULE_KINDS.findIndex(([value]) => value === kind);
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    const next = RULE_KINDS[at + step];
    if (step === 0 || !next) return;
    event.preventDefault();
    pickKind(next[0]);
  };

  return (
    <>
      <Dialog
        title={initial ? 'Edit Formatting Rule' : 'New Formatting Rule'}
        width={520}
        onOk={ok}
        onCancel={onCancel}
        buttons={
          <>
            <PendingButton primary disabled={problem !== undefined} onClick={ok}>
              OK
            </PendingButton>
            <DialogButton onClick={onCancel}>Cancel</DialogButton>
          </>
        }
      >
        <Section title="Select a Rule Type:">
          <ul
            role="listbox"
            aria-label="Select a Rule Type:"
            tabIndex={0}
            className={styles.kinds}
            onKeyDown={onListKey}
          >
            {RULE_KINDS.map(([value, text]) => (
              <li
                key={value}
                role="option"
                aria-selected={value === kind}
                className={styles.kind}
                onClick={() => pickKind(value)}
              >
                {text}
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Edit the Rule Description:">
          {kind === 'values' && (
            <>
              <p className={styles.note}>Format all cells based on their values:</p>
              <Select
                label="Format Style:"
                value={valueStyleOf(rule) ?? 'scale2'}
                options={VALUE_STYLES}
                onChange={(value) => setRule(withValueStyle(rule, value as ValueStyle))}
              />
            </>
          )}
          {rule.type === 'colorScale' && (
            <ScaleEditor
              scale={rule.colorScale}
              theme={theme}
              onChange={(colorScale) => setRule({ ...rule, colorScale })}
            />
          )}
          {rule.type === 'dataBar' && (
            <DataBarEditor
              bar={rule.dataBar}
              theme={theme}
              onChange={(dataBar) => setRule({ ...rule, dataBar })}
              onNegativeAxis={() => setAxis(true)}
            />
          )}
          {rule.type === 'iconSet' && (
            <IconSetEditor
              set={rule.iconSet}
              onChange={(iconSet) => setRule({ ...rule, iconSet })}
            />
          )}
          {kind === 'contains' && <ContainsEditor rule={rule} onChange={setRule} />}
          {rule.type === 'top10' && <TopBottomEditor rule={rule} onChange={setRule} />}
          {rule.type === 'aboveAverage' && <AverageEditor rule={rule} onChange={setRule} />}
          {kind === 'uniqueDup' && <UniqueDupEditor rule={rule} onChange={setRule} />}
          {rule.type === 'expression' && <FormulaEditor rule={rule} onChange={setRule} />}
          {kind !== 'values' && (
            <div className={styles.row}>
              <span>Preview:</span>
              <div style={{ flex: 1 }}>
                <FormatPreview format={rule.format} theme={theme} />
              </div>
              <DialogButton onClick={() => setFormatting(true)}>Format...</DialogButton>
            </div>
          )}
          {problem !== undefined && (
            <p className={styles.note} role="status">
              {problem}
            </p>
          )}
        </Section>
      </Dialog>
      {formatting && (
        <CfFormatDialog
          format={rule.format}
          theme={theme}
          onOk={(format) => {
            setRule({ ...rule, format });
            setFormatting(false);
          }}
          onCancel={() => setFormatting(false)}
        />
      )}
      {axis && rule.type === 'dataBar' && (
        <NegativeAxisDialog
          bar={rule.dataBar}
          theme={theme}
          onOk={(settings) => {
            setRule({ ...rule, dataBar: { ...rule.dataBar, ...settings } });
            setAxis(false);
          }}
          onCancel={() => setAxis(false)}
        />
      )}
    </>
  );
}
