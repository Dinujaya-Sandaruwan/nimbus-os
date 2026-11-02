import type { AutoFilter, DynamicFilterType, FilterCriteria } from '../../shared/model/filter';

import { MONTH_NAMES } from './checklist';
import { fromCustomCondition, operatorOptions } from './customOperators';

/** What a filter button shows: a funnel when its column is filtered, an arrow when sorted by it. */
export interface FilterButtonState {
  filtered: boolean;
  sort?: 'ascending' | 'descending';
  /** The tooltip, e.g. `Region: Equals "East"` over `Sorted Ascending`. */
  tooltip: string;
}

const RELATIVE: Partial<Record<DynamicFilterType, string>> = {
  aboveAverage: 'Above Average',
  belowAverage: 'Below Average',
  tomorrow: 'Tomorrow',
  today: 'Today',
  yesterday: 'Yesterday',
  nextWeek: 'Next Week',
  thisWeek: 'This Week',
  lastWeek: 'Last Week',
  nextMonth: 'Next Month',
  thisMonth: 'This Month',
  lastMonth: 'Last Month',
  nextQuarter: 'Next Quarter',
  thisQuarter: 'This Quarter',
  lastQuarter: 'Last Quarter',
  nextYear: 'Next Year',
  thisYear: 'This Year',
  lastYear: 'Last Year',
  yearToDate: 'Year to Date',
};

/** The Date Filters (or Number Filters) item that sets a dynamic filter: "Next Week", "Quarter 2", "March". */
export function dynamicLabel(type: DynamicFilterType): string {
  const relative = RELATIVE[type];
  if (relative) return relative;
  const quarter = /^Q(\d)$/.exec(type);
  if (quarter) return `Quarter ${quarter[1] ?? ''}`;
  return MONTH_NAMES[Number(type.slice(1)) - 1] ?? type;
}

const quote = (text: string) => `"${text}"`;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Words for a column's filter, as its button's tooltip gives them. */
export function describeCriteria(criteria: FilterCriteria): string {
  switch (criteria.kind) {
    case 'values': {
      const items = criteria.values.map(quote);
      if (criteria.dates.length) items.push('(dates)');
      if (criteria.blank) items.push('(Blanks)');
      if (!items.length) return 'Equals nothing';
      if (items.length > 2) return 'Multiple values';
      return `Equals ${items.join(' or ')}`;
    }
    case 'custom': {
      const labels = new Map(operatorOptions('text'));
      return criteria.conditions
        .map((condition) => {
          const { operator, value } = fromCustomCondition(condition);
          return `${capital(labels.get(operator) ?? operator)} ${quote(value)}`;
        })
        .join(criteria.and ? ' and ' : ' or ');
    }
    case 'top10':
      return `${criteria.top ? 'Top' : 'Bottom'} ${String(criteria.value)} ${criteria.percent ? 'Percent' : 'Items'}`;
    case 'dynamic':
      return dynamicLabel(criteria.type);
    case 'color':
      return criteria.cellColor ? 'Cell Color' : 'Font Color';
    case 'icon':
      return 'Cell Icon';
  }
}

/**
 * The state of the button on column `col` (from 0) of `filter`, whose
 * header reads `name`.
 */
export function filterButtonState(
  filter: AutoFilter,
  col: number,
  name: string,
): FilterButtonState {
  const criteria = filter.columns.find((column) => column.col === col)?.criteria;
  const lines = [`${name}: ${criteria ? describeCriteria(criteria) : '(Showing All)'}`];
  const key = filter.sort?.byColumns ? undefined : filter.sort?.conditions[0];
  const sort =
    key?.ref.left === filter.range.left + col
      ? key.descending
        ? 'descending'
        : 'ascending'
      : undefined;
  if (sort) lines.push(sort === 'ascending' ? 'Sorted Ascending' : 'Sorted Descending');
  return { filtered: criteria !== undefined, ...(sort ? { sort } : {}), tooltip: lines.join('\n') };
}
