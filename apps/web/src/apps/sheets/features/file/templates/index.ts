import type { Workbook } from '../../../shared/model/workbook';

import { monthlyBudget } from './budget';
import { yearCalendar } from './calendar';
import { invoice } from './invoice';
import { loanAmortization } from './loan';
import { todoList } from './todo';

/** File › New's templates, written in code rather than kept as files. */
export interface Template {
  id: string;
  name: string;
  /** The tile's accent, as the thumbnail draws it. */
  accent: string;
  build: (today?: Date) => Workbook;
}

export const TEMPLATES: readonly Template[] = [
  { id: 'budget', name: 'Monthly budget', accent: '#4472c4', build: monthlyBudget },
  { id: 'invoice', name: 'Invoice', accent: '#217346', build: invoice },
  { id: 'todo', name: 'To-do list', accent: '#ed7d31', build: todoList },
  { id: 'loan', name: 'Loan amortization schedule', accent: '#5b9bd5', build: loanAmortization },
  { id: 'calendar', name: 'Any year calendar', accent: '#70ad47', build: yearCalendar },
];

export const templateById = (id: unknown): Template | undefined =>
  TEMPLATES.find((template) => template.id === id);
