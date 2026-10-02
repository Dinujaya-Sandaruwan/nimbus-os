import { formatSqref, parseSqref } from '../../../shared/model/rangeList';
import type {
  DataValidation,
  ValidationErrorStyle,
  ValidationOperator,
  ValidationType,
} from '../../../shared/model/validation';
import type { SheetReadContext, SheetWriteContext } from '../../../shared/ooxml/extension';
import {
  attr,
  boolAttr,
  el,
  findAll,
  kid,
  kids,
  text,
  textOf,
  type Markup,
} from '../../../shared/ooxml/xml';

/**
 * Data validation in `.xlsx`: `<dataValidations>` in the worksheet, plus
 * the extLst copy Excel 2010 and later write for rules whose formulas
 * point at other sheets. Everything is written to `<dataValidations>`,
 * which Excel reads whatever the formulas point at.
 */

export const X14_DV_URI = '{CCE6A557-97BC-4b89-ADB6-D9C93CAAB3DF}';

const TYPES: Record<string, ValidationType> = {
  none: 'any',
  whole: 'whole',
  decimal: 'decimal',
  list: 'list',
  date: 'date',
  time: 'time',
  textLength: 'textLength',
  custom: 'custom',
};

const OPERATORS: readonly ValidationOperator[] = [
  'between',
  'notBetween',
  'equal',
  'notEqual',
  'greaterThan',
  'lessThan',
  'greaterThanOrEqual',
  'lessThanOrEqual',
];

const STYLES: readonly ValidationErrorStyle[] = ['stop', 'warning', 'information'];

/** The message texts a rule has; ones it lacks are left out rather than undefined. */
function texts(
  node: Element,
): Pick<DataValidation, 'promptTitle' | 'prompt' | 'errorTitle' | 'error'> {
  const found: Record<string, string> = {};
  for (const name of ['promptTitle', 'prompt', 'errorTitle', 'error']) {
    const value = attr(node, name);
    if (value !== null) found[name] = value;
  }
  return found;
}

/** One `<dataValidation>`, main or x14 (whose formulas and sqref sit in `xm:` children). */
function readRule(node: Element, x14: boolean): DataValidation | undefined {
  const sqref = x14 ? textOf(kid(node, 'sqref')) : attr(node, 'sqref');
  const ranges = parseSqref(sqref);
  if (!ranges.length) return undefined;
  const formula = (name: string) => {
    const holder = kid(node, name);
    if (!holder) return undefined;
    return (x14 ? textOf(kid(holder, 'f')) : textOf(holder)).replace(/^=/, '');
  };
  const operator = attr(node, 'operator') as ValidationOperator | null;
  const style = attr(node, 'errorStyle') as ValidationErrorStyle | null;
  const rule: DataValidation = {
    ranges,
    type: TYPES[attr(node, 'type') ?? 'none'] ?? 'any',
    operator: operator && OPERATORS.includes(operator) ? operator : 'between',
    formula1: formula('formula1') ?? '',
    allowBlank: boolAttr(node, 'allowBlank', false),
    // .xlsx's showDropDown is true to hide the in-cell drop-down.
    inCellDropdown: !boolAttr(node, 'showDropDown', false),
    showInputMessage: boolAttr(node, 'showInputMessage', false),
    showErrorMessage: boolAttr(node, 'showErrorMessage', false),
    errorStyle: style && STYLES.includes(style) ? style : 'stop',
    ...texts(node),
  };
  const formula2 = formula('formula2');
  if (formula2 !== undefined && (rule.operator === 'between' || rule.operator === 'notBetween'))
    rule.formula2 = formula2;
  return rule;
}

export function readDataValidations(elements: Element[], ctx: SheetReadContext): void {
  const rules = elements.flatMap((group) =>
    kids(group, 'dataValidation').flatMap((node) => readRule(node, false) ?? []),
  );
  if (rules.length) ctx.sheet.validations = [...(ctx.sheet.validations ?? []), ...rules];
}

export function readX14DataValidations(exts: Element[], ctx: SheetReadContext): void {
  const rules = exts
    .flatMap((ext) => findAll(ext, 'dataValidation'))
    .flatMap((node) => readRule(node, true) ?? []);
  if (rules.length) ctx.sheet.validations = [...(ctx.sheet.validations ?? []), ...rules];
}

const TYPE_NAMES: Record<ValidationType, string> = {
  any: 'none',
  whole: 'whole',
  decimal: 'decimal',
  list: 'list',
  date: 'date',
  time: 'time',
  textLength: 'textLength',
  custom: 'custom',
};

function writeRule(rule: DataValidation): string {
  const compares = !['any', 'list', 'custom'].includes(rule.type);
  const two = compares && (rule.operator === 'between' || rule.operator === 'notBetween');
  return el(
    'dataValidation',
    {
      type: rule.type === 'any' ? undefined : TYPE_NAMES[rule.type],
      errorStyle: rule.errorStyle === 'stop' ? undefined : rule.errorStyle,
      operator: compares && rule.operator !== 'between' ? rule.operator : undefined,
      allowBlank: rule.allowBlank || undefined,
      showDropDown: (rule.type === 'list' && !rule.inCellDropdown) || undefined,
      showInputMessage: rule.showInputMessage || undefined,
      showErrorMessage: rule.showErrorMessage || undefined,
      errorTitle: rule.errorTitle,
      error: rule.error,
      promptTitle: rule.promptTitle,
      prompt: rule.prompt,
      sqref: formatSqref(rule.ranges),
    },
    rule.type !== 'any' && rule.formula1 !== '' && el('formula1', {}, text(rule.formula1)),
    two &&
      rule.formula2 !== undefined &&
      rule.formula2 !== '' &&
      el('formula2', {}, text(rule.formula2)),
  );
}

export function writeDataValidations(ctx: SheetWriteContext): Markup {
  const rules = ctx.sheet.validations ?? [];
  if (!rules.length) return undefined;
  return el('dataValidations', { count: rules.length }, ...rules.map(writeRule));
}
