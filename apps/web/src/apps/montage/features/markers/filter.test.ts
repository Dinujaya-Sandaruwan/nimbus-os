import { describe, expect, it } from 'vitest';

import { createMarker } from '../../shared/edit/markers';
import { filterMarkers, markerAt } from './filter';

const markers = [
  createMarker(0, { name: 'Intro', color: 'green' }),
  createMarker(30, { comment: 'Fix the sound here', color: 'red', duration: 20 }),
  createMarker(40, { name: 'Outro', color: 'blue' }),
];

describe('the Markers panel list', () => {
  it('shows every marker with no filter', () => {
    expect(filterMarkers(markers, { colors: new Set(), text: '' })).toHaveLength(3);
  });

  it('keeps the chosen colours and markers whose name or comment has the words', () => {
    const names = (colors: string[], text: string) =>
      filterMarkers(markers, { colors: new Set(colors) as never, text }).map((m) => m.time);
    expect(names(['green', 'blue'], '')).toEqual([0, 40]);
    expect(names([], 'SOUND')).toEqual([30]);
    expect(names(['blue'], 'intro')).toEqual([]);
  });

  it('finds the marker under the playhead, ranged ones across their length', () => {
    expect(markerAt(markers, 0)?.name).toBe('Intro');
    expect(markerAt(markers, 1)).toBeNull();
    expect(markerAt(markers, 40)?.name).toBe('Outro');
    expect(markerAt(markers, 49)?.color).toBe('red');
    expect(markerAt(markers, 50)).toBeNull();
  });
});
