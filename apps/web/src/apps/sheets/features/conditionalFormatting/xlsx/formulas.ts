import type { CfRule, TextRuleType, TimePeriod } from '../../../shared/model/conditionalFormat';

/**
 * The formulas Excel writes into a rule's `<formula>` for the rule types
 * whose test it spells out itself (text, blanks, errors, dates), with
 * `ref` the rule's first cell; and the way back, for text rules whose
 * `text` attribute a file leaves out.
 */

const quote = (text: string) => `"${text.replace(/"/g, '""')}"`;

/** A text rule's operand as a formula: a quoted string, or the formula after `=`. */
function textOperand(text: string): string {
  return text.startsWith('=') ? text.slice(1) : quote(text);
}

const PERIODS: Record<TimePeriod, (ref: string) => string> = {
  today: (r) => `FLOOR(${r},1)=TODAY()`,
  yesterday: (r) => `FLOOR(${r},1)=TODAY()-1`,
  tomorrow: (r) => `FLOOR(${r},1)=TODAY()+1`,
  last7Days: (r) => `AND(TODAY()-FLOOR(${r},1)<=6,FLOOR(${r},1)<=TODAY())`,
  lastWeek: (r) =>
    `AND(TODAY()-ROUNDDOWN(${r},0)>=(WEEKDAY(TODAY())),TODAY()-ROUNDDOWN(${r},0)<(WEEKDAY(TODAY())+7))`,
  thisWeek: (r) =>
    `AND(TODAY()-ROUNDDOWN(${r},0)<=WEEKDAY(TODAY())-1,ROUNDDOWN(${r},0)-TODAY()<=7-WEEKDAY(TODAY()))`,
  nextWeek: (r) =>
    `AND(ROUNDDOWN(${r},0)-TODAY()>(7-WEEKDAY(TODAY())),ROUNDDOWN(${r},0)-TODAY()<(15-WEEKDAY(TODAY())))`,
  lastMonth: (r) =>
    `AND(MONTH(${r})=MONTH(EDATE(TODAY(),0-1)),YEAR(${r})=YEAR(EDATE(TODAY(),0-1)))`,
  thisMonth: (r) => `AND(MONTH(${r})=MONTH(TODAY()),YEAR(${r})=YEAR(TODAY()))`,
  nextMonth: (r) =>
    `AND(MONTH(${r})=MONTH(EDATE(TODAY(),0+1)),YEAR(${r})=YEAR(EDATE(TODAY(),0+1)))`,
};

/** The `<formula>`s a rule is written with, `ref` being its first cell (`A1`). */
export function ruleFormulas(rule: CfRule, ref: string): string[] {
  switch (rule.type) {
    case 'cellIs':
      return rule.formula2 === undefined ? [rule.formula1] : [rule.formula1, rule.formula2];
    case 'expression':
      return [rule.formula];
    case 'containsText':
      return [`NOT(ISERROR(SEARCH(${textOperand(rule.text)},${ref})))`];
    case 'notContainsText':
      return [`ISERROR(SEARCH(${textOperand(rule.text)},${ref}))`];
    case 'beginsWith': {
      const operand = textOperand(rule.text);
      return [`LEFT(${ref},LEN(${operand}))=${operand}`];
    }
    case 'endsWith': {
      const operand = textOperand(rule.text);
      return [`RIGHT(${ref},LEN(${operand}))=${operand}`];
    }
    case 'containsBlanks':
      return [`LEN(TRIM(${ref}))=0`];
    case 'notContainsBlanks':
      return [`LEN(TRIM(${ref}))>0`];
    case 'containsErrors':
      return [`ISERROR(${ref})`];
    case 'notContainsErrors':
      return [`NOT(ISERROR(${ref}))`];
    case 'timePeriod':
      return [PERIODS[rule.period](ref)];
    default:
      return [];
  }
}

const TEXT_PATTERNS: Record<TextRuleType, RegExp> = {
  containsText: /SEARCH\((.+),\$?[A-Z]+\$?\d+\)/i,
  notContainsText: /SEARCH\((.+),\$?[A-Z]+\$?\d+\)/i,
  beginsWith: /^LEFT\(\$?[A-Z]+\$?\d+,LEN\((.+)\)\)=/i,
  endsWith: /^RIGHT\(\$?[A-Z]+\$?\d+,LEN\((.+)\)\)=/i,
};

/**
 * What a text rule looks for, from its formula: the text itself, or `=`
 * and the formula giving it. Undefined when the formula isn't one Excel
 * writes.
 */
export function textFromFormula(type: TextRuleType, formula: string): string | undefined {
  const operand = TEXT_PATTERNS[type].exec(formula)?.[1];
  if (operand === undefined) return undefined;
  const quoted = /^"((?:[^"]|"")*)"$/.exec(operand);
  return quoted ? (quoted[1] ?? '').replace(/""/g, '"') : `=${operand}`;
}
