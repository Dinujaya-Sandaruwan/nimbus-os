import { describe, expect, it } from 'vitest';

import { createWorkbook } from '../../shared/model/workbook';
import { createSheetsStore, isDirty } from '../../shared/store/store';

import { setProperty, withProperty } from './properties';

describe('properties', () => {
  it('sets a property, and takes it out when emptied', () => {
    expect(withProperty({}, 'title', ' Sales ')).toEqual({ title: 'Sales' });
    expect(withProperty({ title: 'Sales' }, 'title', '  ')).toEqual({});
  });

  it('changes a property as an edit that undoes', () => {
    const store = createSheetsStore(createWorkbook());
    setProperty(store, 'title', 'Quarterly');
    expect(store.getState().engine.workbook.properties.title).toBe('Quarterly');
    expect(isDirty(store.getState())).toBe(true);
    store.getState().undo();
    expect(store.getState().engine.workbook.properties.title).toBeUndefined();
  });
});
