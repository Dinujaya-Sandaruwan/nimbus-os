import type { WorkbookProperties } from '../../shared/model/workbook';
import type { SheetsStore } from '../../shared/store/store';

/** The properties File › Info edits in place; the rest are stamped on saving. */
export type TextProperty =
  'title' | 'keywords' | 'description' | 'subject' | 'category' | 'company' | 'creator';

/** `properties` with one changed; an empty value takes it out. */
export function withProperty(
  properties: WorkbookProperties,
  key: TextProperty,
  value: string,
): WorkbookProperties {
  const text = value.trim();
  if (text) return { ...properties, [key]: text };
  return Object.fromEntries(Object.entries(properties).filter(([name]) => name !== key));
}

/** Changes a property as an edit Undo takes back, marking the workbook changed. */
export function setProperty(store: SheetsStore, key: TextProperty, value: string): void {
  store.getState().transact('Properties', (tx) => {
    const { workbook } = store.getState().engine;
    const before = workbook.properties;
    const after = withProperty(before, key, value);
    workbook.properties = after;
    tx.record({
      undo: () => {
        store.getState().engine.workbook.properties = before;
      },
      redo: () => {
        store.getState().engine.workbook.properties = after;
      },
    });
  });
}
