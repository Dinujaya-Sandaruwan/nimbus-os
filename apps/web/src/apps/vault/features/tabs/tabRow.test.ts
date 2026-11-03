import { describe, expect, it } from 'vitest';

import { edgesOf, EDGE_ROOM, scrollToShow } from './tabRow';

describe('edgesOf', () => {
  it('says which way there’s more', () => {
    expect(edgesOf(0, 300, 300)).toEqual({ before: false, after: false });
    expect(edgesOf(0, 600, 300)).toEqual({ before: false, after: true });
    expect(edgesOf(100, 600, 300)).toEqual({ before: true, after: true });
    expect(edgesOf(300, 600, 300)).toEqual({ before: true, after: false });
  });

  it('counts a pixel short of the end as the end', () => {
    expect(edgesOf(299.5, 600, 300)).toEqual({ before: true, after: false });
    expect(edgesOf(1, 600, 600)).toEqual({ before: false, after: false });
  });
});

describe('scrollToShow', () => {
  const row = { scrollLeft: 200, scrollWidth: 2000, clientWidth: 300 };

  it('stays put for a tab already in view', () => {
    expect(scrollToShow({ left: 300, width: 100 }, row)).toBe(200);
  });

  it('moves only as far as it must, leaving room for the fade', () => {
    expect(scrollToShow({ left: 600, width: 100 }, row)).toBe(400 + EDGE_ROOM);
    expect(scrollToShow({ left: 100, width: 100 }, row)).toBe(100 - EDGE_ROOM);
  });

  it('stops at the ends of the row', () => {
    expect(scrollToShow({ left: 0, width: 100 }, row)).toBe(0);
    const end = { scrollLeft: 0, scrollWidth: 800, clientWidth: 300 };
    expect(scrollToShow({ left: 700, width: 100 }, end)).toBe(500);
  });

  it('gives up the room when the tab hardly fits', () => {
    expect(scrollToShow({ left: 600, width: 300 }, row)).toBe(600);
    expect(scrollToShow({ left: 600, width: 400 }, row)).toBe(600);
  });
});
