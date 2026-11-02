import { Check, Select } from '@/components/office/DialogFields';
import { SpinField } from '@/components/office/SpinField';

import type {
  CfOperator,
  CfRule,
  TextRuleType,
  TimePeriod,
} from '../../../../shared/model/conditionalFormat';

import { FormulaBox, ValueBox } from './FormulaBox';
import { TextBox } from './fields';
import styles from './RuleDialog.module.css';

type Edit = (rule: CfRule) => void;

const base = (rule: CfRule) => ({
  ranges: rule.ranges,
  stopIfTrue: rule.stopIfTrue,
  format: rule.format,
});

const SUBJECTS = [
  ['cellIs', 'Cell Value'],
  ['text', 'Specific Text'],
  ['timePeriod', 'Dates Occurring'],
  ['containsBlanks', 'Blanks'],
  ['notContainsBlanks', 'No Blanks'],
  ['containsErrors', 'Errors'],
  ['notContainsErrors', 'No Errors'],
] as const;

const OPERATORS: readonly (readonly [CfOperator, string])[] = [
  ['between', 'between'],
  ['notBetween', 'not between'],
  ['equal', 'equal to'],
  ['notEqual', 'not equal to'],
  ['greaterThan', 'greater than'],
  ['lessThan', 'less than'],
  ['greaterThanOrEqual', 'greater than or equal to'],
  ['lessThanOrEqual', 'less than or equal to'],
];

const TEXT_OPERATORS: readonly (readonly [TextRuleType, string])[] = [
  ['containsText', 'containing'],
  ['notContainsText', 'not containing'],
  ['beginsWith', 'beginning with'],
  ['endsWith', 'ending with'],
];

const PERIODS: readonly (readonly [TimePeriod, string])[] = [
  ['yesterday', 'Yesterday'],
  ['today', 'Today'],
  ['tomorrow', 'Tomorrow'],
  ['last7Days', 'In the last 7 days'],
  ['lastWeek', 'Last week'],
  ['thisWeek', 'This week'],
  ['nextWeek', 'Next week'],
  ['lastMonth', 'Last month'],
  ['thisMonth', 'This month'],
  ['nextMonth', 'Next month'],
];

const isText = (type: string): type is TextRuleType =>
  TEXT_OPERATORS.some(([value]) => value === type);

/** Format only cells with: a cell value comparison, specific text, a date period, blanks or errors. */
export function ContainsEditor({ rule, onChange }: { rule: CfRule; onChange: Edit }) {
  const subject = isText(rule.type) ? 'text' : rule.type;
  const pick = (value: string) => {
    if (value === subject) return;
    if (value === 'cellIs')
      onChange({ ...base(rule), type: 'cellIs', operator: 'between', formula1: '', formula2: '' });
    else if (value === 'text') onChange({ ...base(rule), type: 'containsText', text: '' });
    else if (value === 'timePeriod')
      onChange({ ...base(rule), type: 'timePeriod', period: 'yesterday' });
    else onChange({ ...base(rule), type: value as 'containsBlanks' });
  };

  return (
    <div className={styles.row}>
      <Select label="Format only cells with:" value={subject} options={SUBJECTS} onChange={pick} />
      {rule.type === 'cellIs' && (
        <>
          <Select
            label="Comparison:"
            value={rule.operator}
            options={OPERATORS}
            onChange={(value) => {
              const operator = value as CfOperator;
              const two = operator === 'between' || operator === 'notBetween';
              onChange({ ...rule, operator, formula2: two ? (rule.formula2 ?? '') : undefined });
            }}
          />
          <ValueBox
            key={`${rule.operator}-1`}
            label="Value:"
            formula={rule.formula1}
            onChange={(formula1) => onChange({ ...rule, formula1 })}
          />
          {rule.formula2 !== undefined && (
            <ValueBox
              label="and"
              formula={rule.formula2}
              onChange={(formula2) => onChange({ ...rule, formula2 })}
            />
          )}
        </>
      )}
      {isText(rule.type) && 'text' in rule && (
        <>
          <Select
            label="Text comparison:"
            value={rule.type}
            options={TEXT_OPERATORS}
            onChange={(value) =>
              onChange({ ...base(rule), type: value as TextRuleType, text: rule.text })
            }
          />
          <TextBox
            label="Text:"
            value={rule.text}
            onChange={(text) => onChange({ ...rule, text })}
          />
        </>
      )}
      {rule.type === 'timePeriod' && (
        <Select
          label="Period:"
          value={rule.period}
          options={PERIODS}
          onChange={(value) => onChange({ ...rule, period: value as TimePeriod })}
        />
      )}
    </div>
  );
}

/** Format values that rank in the: Top or Bottom, a count, and % of the selected range. */
export function TopBottomEditor({
  rule,
  onChange,
}: {
  rule: Extract<CfRule, { type: 'top10' }>;
  onChange: Edit;
}) {
  return (
    <div className={styles.row}>
      <Select
        label="Format values that rank in the:"
        value={rule.bottom ? 'bottom' : 'top'}
        options={[
          ['top', 'Top'],
          ['bottom', 'Bottom'],
        ]}
        onChange={(value) => onChange({ ...rule, bottom: value === 'bottom' })}
      />
      <SpinField
        label="Rank:"
        value={rule.rank}
        step={1}
        format={(rank) => String(rank)}
        parse={(text) => (/^\s*\d+\s*$/.test(text) ? Number(text) : null)}
        min={1}
        max={rule.percent ? 100 : 1000}
        onChange={(rank) => onChange({ ...rule, rank })}
      />
      <Check
        label="% of the selected range"
        checked={rule.percent}
        onChange={(percent) => onChange({ ...rule, percent })}
      />
    </div>
  );
}

const AVERAGES = [
  ['above', 'above'],
  ['below', 'below'],
  ['equalAbove', 'equal or above'],
  ['equalBelow', 'equal or below'],
  ['sd1Above', '1 std dev above'],
  ['sd1Below', '1 std dev below'],
  ['sd2Above', '2 std dev above'],
  ['sd2Below', '2 std dev below'],
  ['sd3Above', '3 std dev above'],
  ['sd3Below', '3 std dev below'],
] as const;

function averageKey(rule: Extract<CfRule, { type: 'aboveAverage' }>): string {
  const side = rule.below ? 'Below' : 'Above';
  if (rule.stdDev > 0) return `sd${String(rule.stdDev)}${side}`;
  if (rule.equal) return `equal${side}`;
  return side.toLowerCase();
}

/** Format values that are: above or below the average, or standard deviations from it. */
export function AverageEditor({
  rule,
  onChange,
}: {
  rule: Extract<CfRule, { type: 'aboveAverage' }>;
  onChange: Edit;
}) {
  return (
    <div className={styles.row}>
      <Select
        label="Format values that are:"
        value={averageKey(rule)}
        options={AVERAGES}
        onChange={(value) => {
          const below = /below/i.test(value);
          const sd = /^sd(\d)/.exec(value);
          onChange({
            ...rule,
            below,
            equal: value.startsWith('equal'),
            stdDev: sd ? Number(sd[1]) : 0,
          });
        }}
      />
      <span>the average for the selected range</span>
    </div>
  );
}

/** Format all: duplicate or unique values in the selected range. */
export function UniqueDupEditor({ rule, onChange }: { rule: CfRule; onChange: Edit }) {
  return (
    <div className={styles.row}>
      <Select
        label="Format all:"
        value={rule.type === 'uniqueValues' ? 'unique' : 'duplicate'}
        options={[
          ['duplicate', 'duplicate'],
          ['unique', 'unique'],
        ]}
        onChange={(value) =>
          onChange({ ...base(rule), type: value === 'unique' ? 'uniqueValues' : 'duplicateValues' })
        }
      />
      <span>values in the selected range</span>
    </div>
  );
}

/** Format values where this formula is true. */
export function FormulaEditor({
  rule,
  onChange,
}: {
  rule: Extract<CfRule, { type: 'expression' }>;
  onChange: Edit;
}) {
  return (
    <FormulaBox
      label="Format values where this formula is true:"
      formula={rule.formula}
      onChange={(formula) => onChange({ ...rule, formula })}
    />
  );
}
