import { describe, expect, it } from 'vitest';

import { createBin, createProject, createSequence } from '../../shared/model/create';
import { addItems } from '../../shared/model/items';
import { clickSelect, listRows, stepSelect, type Selection } from './rows';

const NAME = { column: 'name', descending: false } as const;

describe('project rows', () => {
  it('lists expanded bins’ contents beneath them, indented', () => {
    const footage = createBin('Footage');
    const day = createBin('Day 1', footage.id);
    const seq = createSequence('Assembly');
    const inner = createSequence('Cut', undefined, day.id);
    const project = addItems(createProject(), [footage, day, seq, inner]);
    const rows = (expanded: string[]) =>
      listRows(project, null, '', NAME, new Set(expanded)).map(
        (r) => `${'-'.repeat(r.depth)}${r.item.name}`,
      );
    expect(rows([])).toEqual(['Assembly', 'Footage']);
    expect(rows([footage.id, day.id])).toEqual(['Assembly', 'Footage', '-Day 1', '--Cut']);
    expect(listRows(project, null, 'cu', NAME, new Set()).map((r) => r.item.name)).toEqual(['Cut']);
  });
});

describe('selecting rows', () => {
  const order = ['a', 'b', 'c', 'd'];
  const none: Selection = { selected: [], anchor: null, lead: null };
  const plain = { toggle: false, range: false };

  it('selects one, toggles with Ctrl and ranges with Shift', () => {
    const one = clickSelect(none, order, 'b', plain);
    expect(one.selected).toEqual(['b']);
    const range = clickSelect(one, order, 'd', { toggle: false, range: true });
    expect(range.selected).toEqual(['b', 'c', 'd']);
    const toggled = clickSelect(range, order, 'c', { toggle: true, range: false });
    expect(toggled.selected).toEqual(['b', 'd']);
  });

  it('steps with the arrow keys and extends with Shift', () => {
    const start = clickSelect(none, order, 'c', plain);
    expect(stepSelect(start, order, 1, false).selected).toEqual(['d']);
    const up = stepSelect(stepSelect(start, order, -1, true), order, -1, true);
    expect(up.selected).toEqual(['a', 'b', 'c']);
    expect(stepSelect(up, order, 1, true).selected).toEqual(['b', 'c']);
    expect(stepSelect(none, order, -1, false).selected).toEqual(['d']);
  });
});
