import { describe, expect, it } from 'vitest';

import '../engine/functions/index';
import { argumentShown, signatureOf } from '../engine/signatures';

import { startEdit } from './editing';
import {
  acceptCompletion,
  argumentAt,
  completionAt,
  dismissCompletion,
  moveCompletion,
  shownCompletion,
} from './formulaHelp';
import { colouredRuns, formulaRefs, REF_COLOURS } from './formulaRefs';
import { activeSheetOf, createSheetsStore } from './store';

describe('Formula AutoComplete', () => {
  it('lists the functions a name being typed could be', () => {
    const completion = completionAt('=1+SU', 5);
    expect(completion).toMatchObject({ start: 3, end: 5 });
    expect(completion?.names).toContain('SUM');
    expect(completion?.names.every((name) => name.startsWith('SU'))).toBe(true);
    expect(completionAt('=SUM', 2)).toBeNull();
    expect(completionAt('SU', 2)).toBeNull();
    expect(completionAt('="SU', 4)).toBeNull();
  });

  it('moves through the list, puts the pick in with its parenthesis, and goes away on Escape', () => {
    const store = createSheetsStore();
    startEdit(store, { text: '=SU' });
    const names = completionAt('=SU', 3)?.names ?? [];
    expect(moveCompletion(store, 1)).toBe(true);
    const edit = store.getState().edit;
    expect(edit && shownCompletion(edit)?.pick).toBe(1);
    expect(acceptCompletion(store)).toBe(true);
    expect(store.getState().edit?.text).toBe(`=${names[1] ?? ''}(`);

    startEdit(store, { text: '=SU' });
    expect(dismissCompletion(store)).toBe(true);
    const dismissed = store.getState().edit;
    expect(dismissed && shownCompletion(dismissed)).toBeNull();
  });
});

describe('the argument tip', () => {
  it('names the function the caret is in and which argument', () => {
    expect(argumentAt('=SUM(1,', 7)).toEqual({ name: 'SUM', index: 1 });
    expect(argumentAt('=IF(A1>(2+3),', 13)).toEqual({ name: 'IF', index: 1 });
    expect(argumentAt('=ROUND(SUM(1,2),', 16)).toEqual({ name: 'ROUND', index: 1 });
    expect(argumentAt('=SUM(1)+', 8)).toBeNull();
  });

  it('shows the arguments by name, `...` repeating the last', () => {
    const sum = signatureOf('sum');
    expect(sum?.args).toEqual(['number1', '[number2]', '...']);
    expect(sum && argumentShown(sum, 5)).toBe(1);
    expect(signatureOf('NO.SUCH.FUNCTION')).toBeUndefined();
  });

  it('writes out more repeating arguments as they are typed', () => {
    const sum = signatureOf('SUM', 3);
    expect(sum?.args).toEqual(['number1', '[number2]', '[number3]', '[number4]', '...']);
    expect(sum && argumentShown(sum, 3)).toBe(3);
    const vlookup = signatureOf('VLOOKUP', 1);
    expect(vlookup?.args).toEqual([
      'lookup_value',
      'table_array',
      'col_index_num',
      '[range_lookup]',
    ]);
    expect(vlookup?.description).toMatch(/^Looks for a value/);
  });
});

describe('formulaRefs', () => {
  it('colours each reference, the same one twice alike, and finds other sheets', () => {
    const store = createSheetsStore();
    const state = store.getState();
    const sheet = activeSheetOf(state);
    const refs = formulaRefs(
      `=A1+B2:C3+a1+${sheet.name}!D4+Nowhere!A1`,
      state.engine.workbook,
      sheet.id,
    );
    expect(refs.map((ref) => ref.color)).toEqual([
      REF_COLOURS[0],
      REF_COLOURS[1],
      REF_COLOURS[0],
      REF_COLOURS[2],
    ]);
    expect(refs[1]?.range).toEqual({ top: 1, left: 1, bottom: 2, right: 2 });
    expect(colouredRuns('=A1+2', refs.slice(0, 1))).toEqual([
      { text: '=' },
      { text: 'A1', color: REF_COLOURS[0] },
      { text: '+2' },
    ]);
    expect(formulaRefs('A1', state.engine.workbook, sheet.id)).toEqual([]);
  });
});
