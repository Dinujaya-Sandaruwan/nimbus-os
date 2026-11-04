import { describe, expect, it } from 'vitest';

import { labelsFor, namedAround, placeLabels, type LabelScene, type Rect } from './labels';
import type { GraphNode } from './simulation';

const SIZE = { width: 800, height: 600 };

const node = (id: string, x: number, y: number, degree = 1): GraphNode =>
  ({ id, label: id, x, y, degree }) as GraphNode;

const wish = (item: string, x: number, y: number, width = 60, keepInside = false) => ({
  item,
  x,
  below: y + 8,
  above: y - 8,
  width,
  keepInside,
});

describe('placeLabels', () => {
  it('shows a name under its note when there is room', () => {
    const [placed] = placeLabels([wish('a', 100, 100)], SIZE, []);
    expect(placed).toEqual({ item: 'a', left: 70, top: 108 });
  });

  it('moves a name above its note when something already has the place below', () => {
    const placed = placeLabels([wish('a', 100, 100), wish('b', 100, 100)], SIZE, []);
    expect(placed[1]?.item).toBe('b');
    expect(placed[1]?.top).toBeLessThan(100);
  });

  it('leaves out a name that fits in neither place, keeping the ones asked for first', () => {
    const placed = placeLabels(
      [wish('a', 100, 100), wish('b', 100, 100), wish('c', 100, 100)],
      SIZE,
      [],
    );
    expect(placed.map(({ item }) => item)).toEqual(['a', 'b']);
  });

  it('never puts a name under something on top of the graph', () => {
    const filterBox: Rect = { left: 0, top: 0, right: 300, bottom: 40 };
    const placed = placeLabels([wish('a', 100, 20), wish('b', 100, 80)], SIZE, [filterBox]);
    expect(placed.map(({ item }) => item)).toEqual(['b']);
  });

  it('slides a name along to keep it whole, if it was asked for', () => {
    const [placed] = placeLabels([wish('a', 790, 100, 60, true)], SIZE, []);
    expect(placed?.left).toBe(740);
  });

  it('skips a name entirely off the canvas', () => {
    expect(placeLabels([wish('a', 2000, 100)], SIZE, [])).toEqual([]);
  });
});

describe('namedAround', () => {
  it('keeps the note and only its best-connected neighbours', () => {
    const focus = node('hub', 0, 0, 40);
    const others = Array.from({ length: 40 }, (_, at) => node(`n${at}`, 0, 0, at));
    const named = [...namedAround(new Set([focus, ...others]))];
    expect(named[0]).toBe(focus);
    expect(named).toHaveLength(13);
    expect(named).toContain(others[39]);
    expect(named).not.toContain(others[0]);
  });

  it('copes with nothing', () => {
    expect(namedAround(new Set()).size).toBe(0);
  });
});

describe('labelsFor', () => {
  const scene = (overrides: Partial<LabelScene>): LabelScene => ({
    nodes: [],
    originX: 400,
    originY: 300,
    scale: 1,
    size: SIZE,
    blocked: [],
    active: null,
    near: new Set(),
    dim: 0,
    zoomed: 0,
    namesMatches: false,
    filterDim: 0,
    filteredOut: () => false,
    fade: () => 1,
    radiusOf: () => 5,
    measure: (text) => text.length * 6,
    ...overrides,
  });

  it('names a hovered hub and a few neighbours, with none touching', () => {
    const hub = node('hub', 0, 0, 45);
    const others = Array.from({ length: 45 }, (_, at) => {
      const angle = (at / 45) * Math.PI * 2;
      return node(`neighbour ${at}`, Math.cos(angle) * 40, Math.sin(angle) * 40, 1);
    });
    const labels = labelsFor(
      scene({ nodes: [hub, ...others], near: new Set([hub, ...others]), dim: 1 }),
    );
    expect(labels[0]?.text).toBe('hub');
    expect(labels.length).toBeLessThanOrEqual(13);
    const boxes = labels.map(({ left, top, text }) => ({
      left,
      top,
      right: left + text.length * 6,
      bottom: top + 15,
    }));
    boxes.forEach((a, at) => {
      for (const b of boxes.slice(at + 1)) {
        expect(a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).toBe(
          false,
        );
      }
    });
  });

  it('puts the hovered note ahead of a better-connected neighbour', () => {
    const leaf = node('leaf', 0, 0, 1);
    const hub = node('big', 0, 0, 90);
    const labels = labelsFor(scene({ nodes: [hub, leaf], near: new Set([leaf, hub]), dim: 1 }));
    expect(labels[0]?.text).toBe('leaf');
  });

  it('keeps names away when zoomed far out, except for the note in front', () => {
    const labels = labelsFor(scene({ nodes: [node('a', 0, 0), node('b', 100, 100)], active: 'b' }));
    expect(labels.map(({ text }) => text)).toEqual(['b']);
    expect(labels[0]?.halo).toBe(true);
  });

  it('lets zoomed-in names give way to each other, the better connected kept', () => {
    const labels = labelsFor(
      scene({
        nodes: [node('small', 0, 0, 1), node('large', 0, 0, 9), node('third', 0, 0, 3)],
        zoomed: 1,
      }),
    );
    expect(labels.map(({ text }) => text)).toEqual(['large', 'third']);
    expect(labels[0]?.halo).toBe(false);
  });

  it('drops the names of notes the filter took out', () => {
    const labels = labelsFor(
      scene({
        nodes: [node('kept', 0, 0), node('gone', 200, 0)],
        zoomed: 1,
        filterDim: 1,
        namesMatches: true,
        filteredOut: ({ id }) => id === 'gone',
      }),
    );
    expect(labels.map(({ text }) => text)).toEqual(['kept']);
  });
});
