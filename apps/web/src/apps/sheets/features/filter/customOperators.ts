import type { CustomCondition, CustomFilter, CustomOperator } from '../../shared/model/filter';

import type { ColumnKind } from './checklist';

/**
 * The comparisons Custom AutoFilter lists. Files keep only six operators;
 * Begins With, Ends With and Contains are equals with `*` added (and
 * their negations does not equal), so they are worked back out on reading.
 */
export type FilterOperator =
  | CustomOperator
  | 'beginsWith'
  | 'notBeginsWith'
  | 'endsWith'
  | 'notEndsWith'
  | 'contains'
  | 'notContains';

/** A condition as the dialog shows it: the comparison and the text typed. */
export interface OperatorCondition {
  operator: FilterOperator;
  value: string;
}

const VALUE_COMPARE = [
  ['equal', 'equals'],
  ['notEqual', 'does not equal'],
  ['greaterThan', 'is greater than'],
  ['greaterThanOrEqual', 'is greater than or equal to'],
  ['lessThan', 'is less than'],
  ['lessThanOrEqual', 'is less than or equal to'],
] as const;

const COMPARE: Record<ColumnKind, readonly (readonly [CustomOperator, string])[]> = {
  text: VALUE_COMPARE,
  number: VALUE_COMPARE,
  date: [
    ['equal', 'equals'],
    ['notEqual', 'does not equal'],
    ['greaterThan', 'is after'],
    ['greaterThanOrEqual', 'is after or equal to'],
    ['lessThan', 'is before'],
    ['lessThanOrEqual', 'is before or equal to'],
  ],
};

const PATTERNS: readonly (readonly [FilterOperator, string])[] = [
  ['beginsWith', 'begins with'],
  ['notBeginsWith', 'does not begin with'],
  ['endsWith', 'ends with'],
  ['notEndsWith', 'does not end with'],
  ['contains', 'contains'],
  ['notContains', 'does not contain'],
];

/** The operator list of Custom AutoFilter for a column of `kind`, as [operator, label]. */
export function operatorOptions(kind: ColumnKind): (readonly [FilterOperator, string])[] {
  return [...COMPARE[kind], ...PATTERNS];
}

/** A dialog condition as files keep it. */
export function toCustomCondition({ operator, value }: OperatorCondition): CustomCondition {
  switch (operator) {
    case 'beginsWith':
      return { operator: 'equal', value: `${value}*` };
    case 'notBeginsWith':
      return { operator: 'notEqual', value: `${value}*` };
    case 'endsWith':
      return { operator: 'equal', value: `*${value}` };
    case 'notEndsWith':
      return { operator: 'notEqual', value: `*${value}` };
    case 'contains':
      return { operator: 'equal', value: `*${value}*` };
    case 'notContains':
      return { operator: 'notEqual', value: `*${value}*` };
    default:
      return { operator, value };
  }
}

const plain = (text: string) => !/[*?~]/.test(text);

/** A kept condition as the dialog shows it: `equal "ab*"` is begins with "ab". */
export function fromCustomCondition({ operator, value }: CustomCondition): OperatorCondition {
  if (operator !== 'equal' && operator !== 'notEqual') return { operator, value };
  const not = operator === 'notEqual';
  const starts = value.startsWith('*');
  const ends = value.endsWith('*') && !value.endsWith('~*');
  if (starts && ends && value.length > 2 && plain(value.slice(1, -1)))
    return { operator: not ? 'notContains' : 'contains', value: value.slice(1, -1) };
  if (ends && !starts && value.length > 1 && plain(value.slice(0, -1)))
    return { operator: not ? 'notBeginsWith' : 'beginsWith', value: value.slice(0, -1) };
  if (starts && !ends && value.length > 1 && plain(value.slice(1)))
    return { operator: not ? 'notEndsWith' : 'endsWith', value: value.slice(1) };
  return { operator, value };
}

/** The menu items of Text, Number and Date Filters that open Custom AutoFilter, and what they fill in. */
export type FilterPreset =
  | 'equal'
  | 'notEqual'
  | 'beginsWith'
  | 'endsWith'
  | 'contains'
  | 'notContains'
  | 'greaterThan'
  | 'greaterThanOrEqual'
  | 'lessThan'
  | 'lessThanOrEqual'
  | 'between'
  | 'custom';

/** The Custom AutoFilter a menu item opens on. */
export function presetFilter(preset: FilterPreset): CustomFilter {
  if (preset === 'between')
    return {
      kind: 'custom',
      and: true,
      conditions: [
        { operator: 'greaterThanOrEqual', value: '' },
        { operator: 'lessThanOrEqual', value: '' },
      ],
    };
  const operator: FilterOperator = preset === 'custom' ? 'equal' : preset;
  return { kind: 'custom', and: true, conditions: [toCustomCondition({ operator, value: '' })] };
}
