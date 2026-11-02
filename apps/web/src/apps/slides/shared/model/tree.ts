/** Finding and changing elements wherever they sit, groups included. */
import type { GroupElement, SlideElement } from './types';

export function findElement(
  elements: readonly SlideElement[],
  id: string,
): SlideElement | undefined {
  for (const element of elements) {
    if (element.id === id) return element;
    if (element.kind === 'group') {
      const found = findElement(element.children, id);
      if (found) return found;
    }
  }
  return undefined;
}

/** Applies `change` to the elements in `ids`, keeping everything else the same object. */
export function mapElements(
  elements: readonly SlideElement[],
  ids: ReadonlySet<string>,
  change: (element: SlideElement) => SlideElement,
): SlideElement[] {
  let changed = false as boolean;
  const out = elements.map((element) => {
    if (ids.has(element.id)) {
      const next = change(element);
      if (next !== element) changed = true;
      return next;
    }
    if (element.kind === 'group') {
      const children = mapElements(element.children, ids, change);
      if (children !== element.children) {
        changed = true;
        return { ...element, children };
      }
    }
    return element;
  });
  return changed ? out : [...elements];
}

/** Every element's leaves, for walking through a group's children. */
export function* leaves(elements: readonly SlideElement[]): Generator<SlideElement> {
  for (const element of elements) {
    if (element.kind === 'group') yield* leaves(element.children);
    else yield element;
  }
}

/** Moves an element by `dx, dy`, carrying a group's children. */
export function moved<T extends SlideElement>(element: T, dx: number, dy: number): T {
  const next = { ...element, x: element.x + dx, y: element.y + dy };
  if (next.kind === 'group')
    (next as unknown as GroupElement).children = (next as unknown as GroupElement).children.map(
      (child) => moved(child, dx, dy),
    );
  if (element.ph) next.ownBox = true;
  return next;
}

/** Sets an element's box, scaling a group's children to fit. */
export function withBox<T extends SlideElement>(
  element: T,
  box: { x: number; y: number; w: number; h: number; rot?: number },
): T {
  const next = { ...element, ...box };
  if (element.ph) next.ownBox = true;
  if (next.kind === 'table' && (box.w !== element.w || box.h !== element.h)) {
    const sx = element.w ? box.w / element.w : 1;
    const sy = element.h ? box.h / element.h : 1;
    if (element.kind === 'table') {
      next.cols = element.cols.map((col) => col * sx);
      next.rows = element.rows.map((row) => ({ ...row, h: row.h * sy }));
    }
  }
  if (next.kind === 'group') {
    const sx = element.w ? box.w / element.w : 1;
    const sy = element.h ? box.h / element.h : 1;
    (next as unknown as GroupElement).children = (next as unknown as GroupElement).children.map(
      (child) =>
        withBox(child, {
          x: box.x + (child.x - element.x) * sx,
          y: box.y + (child.y - element.y) * sy,
          w: child.w * sx,
          h: child.h * sy,
        }),
    );
  }
  return next;
}
