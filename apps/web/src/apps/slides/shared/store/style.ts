/** Changing the look of whatever's selected, down through groups. */
import { mapElements, leaves } from '../model/tree';
import type {
  BodyProps,
  Fill,
  LineStyle,
  Shadow,
  ShapeElement,
  SlideElement,
} from '../model/types';

import { inRange, type Store } from './ops';

function inGroups(
  element: SlideElement,
  change: (each: SlideElement) => SlideElement,
): SlideElement {
  if (element.kind !== 'group') return change(element);
  const ids = new Set([...leaves(element.children)].map((each) => each.id));
  return { ...element, children: mapElements(element.children, ids, change) };
}

function changeSelected(
  store: Store,
  change: (element: SlideElement) => SlideElement,
  label: string,
  coalesce?: string,
): void {
  const state = store.getState();
  state.updateElements(state.selection, (element) => inGroups(element, change), label, coalesce);
}

function withoutUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, each]) => each !== undefined)) as T;
}

/** A shape's fill, or the fill of the table cells selected. */
export function setFill(store: Store, fill: Fill | undefined, coalesce?: string): void {
  const range = store.getState().cellRange;
  const editing = store.getState().editing;
  changeSelected(
    store,
    (element) => {
      if (element.kind === 'shape') return withoutUndefined({ ...element, fill });
      if (element.kind !== 'table') return element;
      const isCell = (r: number, c: number) => {
        if (range?.id === element.id) return inRange(range, r, c);
        if (editing?.id === element.id && editing.cell)
          return editing.cell[0] === r && editing.cell[1] === c;
        return true;
      };
      return {
        ...element,
        rows: element.rows.map((row, r) => ({
          ...row,
          cells: row.cells.map((cell, c) =>
            isCell(r, c) ? withoutUndefined({ ...cell, fill }) : cell,
          ),
        })),
      };
    },
    'Fill',
    coalesce,
  );
}

/** Merges into the outline of shapes and pictures. */
export function patchLine(store: Store, patch: LineStyle, coalesce?: string): void {
  changeSelected(
    store,
    (element) =>
      element.kind === 'shape' || element.kind === 'picture'
        ? { ...element, line: withoutUndefined({ ...element.line, ...patch }) }
        : element,
    'Outline',
    coalesce,
  );
}

export function setShadow(store: Store, shadow: Shadow | undefined, coalesce?: string): void {
  changeSelected(
    store,
    (element) =>
      element.kind === 'shape' || element.kind === 'picture'
        ? withoutUndefined({ ...element, shadow })
        : element,
    'Shadow',
    coalesce,
  );
}

/** Merges into how a shape holds its text: where it anchors, its margins and its fit. */
export function patchBody(store: Store, patch: BodyProps, label: string): void {
  changeSelected(
    store,
    (element) => {
      if (element.kind !== 'shape') return element;
      const text = element.text ?? { body: {}, paras: [{ runs: [] }] };
      return {
        ...element,
        text: { ...text, body: withoutUndefined({ ...text.body, ...patch }) },
      } satisfies ShapeElement;
    },
    label,
  );
}

/** The first shape in a selection, looking inside groups. */
export function firstShape(elements: readonly SlideElement[]): ShapeElement | undefined {
  for (const element of leaves(elements)) if (element.kind === 'shape') return element;
  return undefined;
}
