/**
 * Changing where layers sit: grouping, ungrouping and arranging, and
 * adding new layers in the right place.
 */
import {
  createGroup,
  findLayer,
  findPlace,
  insertAbove,
  insertLayer,
  moveLayer,
  nextLayerName,
  removeLayer,
  type Doc,
  type Layer,
} from './document';

/** Adds a layer just above the active one and makes it active. */
export function addLayer(doc: Doc, layer: Layer): Doc {
  return { ...doc, layers: insertAbove(doc.layers, layer, doc.activeId), activeId: layer.id };
}

/** Puts a layer into a new group in its place. */
export function groupLayer(doc: Doc, id: string): Doc {
  const layer = findLayer(doc.layers, id);
  const place = findPlace(doc.layers, id);
  if (!layer || !place) return doc;
  const group = createGroup(nextLayerName(doc.layers, 'Group'), [layer]);
  const layers = insertLayer(
    removeLayer(doc.layers, id),
    group,
    place.parent?.id ?? null,
    place.index,
  );
  return { ...doc, layers, activeId: group.id };
}

/** Takes a group's layers out into its place, and removes the group. */
export function ungroupLayer(doc: Doc, id: string): Doc {
  const group = findLayer(doc.layers, id);
  const place = findPlace(doc.layers, id);
  if (group?.kind !== 'group' || !place) return doc;
  const parent = place.parent?.id ?? null;
  let layers = removeLayer(doc.layers, id);
  group.children.forEach((child, i) => {
    layers = insertLayer(layers, child, parent, place.index + i);
  });
  const top = group.children.at(-1);
  return { ...doc, layers, activeId: top?.id ?? doc.activeId };
}

export type Arrange = 'front' | 'forward' | 'backward' | 'back';

/** Moves a layer among its siblings. */
export function arrangeLayer(doc: Doc, id: string, to: Arrange): Doc {
  const place = findPlace(doc.layers, id);
  if (!place) return doc;
  const last = place.siblings.length - 1;
  const index = { front: last, forward: place.index + 1, backward: place.index - 1, back: 0 }[to];
  if (index < 0 || index > last || index === place.index) return doc;
  // moveLayer counts the slot before removing the layer.
  const slot = index > place.index ? index + 1 : index;
  return { ...doc, layers: moveLayer(doc.layers, id, place.parent?.id ?? null, slot) };
}

/** Whether a layer can move that way among its siblings. */
export function canArrange(doc: Doc, id: string | null, to: Arrange): boolean {
  const place = id ? findPlace(doc.layers, id) : null;
  if (!place) return false;
  return to === 'front' || to === 'forward'
    ? place.index < place.siblings.length - 1
    : place.index > 0;
}
