import { describe, expect, it } from 'vitest';

import { createDocument } from '../engine/document';
import { createStudioStore } from '../state/store';
import { clearGuides, dragGuide, guideAt, guidePosition } from './guides';

const store = () => createStudioStore(createDocument(100, 80), null, 'x');

describe('guides', () => {
  it('adds a guide dragged onto the canvas, as a step that undoes', () => {
    const s = store();
    const drag = dragGuide(s, 'vertical', null);
    drag.move({ x: 40.4, y: 10 });
    expect(s.getState().draftGuide?.position).toBe(40);
    drag.up({ x: 40.4, y: 10 });
    expect(s.getState().draftGuide).toBeNull();
    expect(s.getState().doc.guides.map((g) => g.position)).toEqual([40]);
    s.getState().undo();
    expect(s.getState().doc.guides).toEqual([]);
  });

  it('adds nothing when dropped off the canvas', () => {
    const s = store();
    dragGuide(s, 'horizontal', null).up({ x: 10, y: -5 });
    expect(s.getState().doc.guides).toEqual([]);
  });

  it('moves a guide, and removes it when dragged off', () => {
    const s = store();
    dragGuide(s, 'horizontal', null).up({ x: 0, y: 20 });
    const guide = s.getState().doc.guides[0];
    if (!guide) throw new Error('no guide');
    dragGuide(s, 'horizontal', guide).up({ x: 0, y: 30 });
    expect(s.getState().doc.guides.map((g) => g.position)).toEqual([30]);
    dragGuide(s, 'horizontal', s.getState().doc.guides[0] ?? null).up({ x: 0, y: 500 });
    expect(s.getState().doc.guides).toEqual([]);
  });

  it('finds the guide under the pointer at any zoom', () => {
    const s = store();
    dragGuide(s, 'vertical', null).up({ x: 50, y: 0 });
    s.getState().setView({ zoom: 2, x: 10, y: 0 });
    expect(guideAt(s.getState(), { x: 112, y: 5 })?.position).toBe(50);
    expect(guideAt(s.getState(), { x: 120, y: 5 })).toBeNull();
    s.getState().set({ showGuides: false });
    expect(guideAt(s.getState(), { x: 110, y: 5 })).toBeNull();
  });

  it('clears every guide in one step', () => {
    const s = store();
    dragGuide(s, 'vertical', null).up({ x: 5, y: 0 });
    dragGuide(s, 'horizontal', null).up({ x: 0, y: 5 });
    clearGuides(s);
    expect(s.getState().doc.guides).toEqual([]);
    s.getState().undo();
    expect(s.getState().doc.guides).toHaveLength(2);
  });

  it('rounds to whole pixels and allows the canvas edges', () => {
    const doc = { width: 100, height: 80 };
    expect(guidePosition(doc, 'vertical', { x: 100, y: 0 })).toBe(100);
    expect(guidePosition(doc, 'vertical', { x: 101, y: 0 })).toBeNull();
    expect(guidePosition(doc, 'horizontal', { x: 0, y: 0.4 })).toBe(0);
  });
});
