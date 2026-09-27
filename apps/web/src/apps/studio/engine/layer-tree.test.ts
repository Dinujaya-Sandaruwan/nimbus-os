import { describe, expect, it } from 'vitest';

import { createDocument, createPixelLayer, type Doc } from './document';
import { addLayer, arrangeLayer, groupLayer, ungroupLayer } from './layer-tree';
import { createPixels } from './pixels';

function threeLayers(): Doc {
  let doc = createDocument(4, 4);
  doc = addLayer(doc, createPixelLayer('B', createPixels(1, 1)));
  doc = addLayer(doc, createPixelLayer('C', createPixels(1, 1)));
  return doc;
}

const names = (doc: Doc) => doc.layers.map((l) => l.name);

describe('layer tree', () => {
  it('adds layers above the active one', () => {
    expect(names(threeLayers())).toEqual(['Background', 'B', 'C']);
  });

  it('arranges layers', () => {
    const doc = threeLayers();
    const bottom = doc.layers[0]?.id ?? '';
    expect(names(arrangeLayer(doc, bottom, 'front'))).toEqual(['B', 'C', 'Background']);
    expect(names(arrangeLayer(doc, bottom, 'forward'))).toEqual(['B', 'Background', 'C']);
    const top = doc.layers[2]?.id ?? '';
    expect(names(arrangeLayer(doc, top, 'back'))).toEqual(['C', 'Background', 'B']);
    expect(arrangeLayer(doc, top, 'forward')).toBe(doc);
  });

  it('groups and ungroups in place', () => {
    const doc = threeLayers();
    const middle = doc.layers[1]?.id ?? '';
    const grouped = groupLayer(doc, middle);
    expect(names(grouped)).toEqual(['Background', 'Group 1', 'C']);
    const back = ungroupLayer(grouped, grouped.activeId ?? '');
    expect(names(back)).toEqual(['Background', 'B', 'C']);
  });
});
