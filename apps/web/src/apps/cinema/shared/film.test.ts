import { describe, expect, it } from 'vitest';

import { backdropPath, filmOfPath, posterPath, previewAt, sheetPath } from './film';

describe('film paths', () => {
  it('finds pictures in the hidden folder beside a film', () => {
    const path = '/home/a/Videos/Some Film (2016).mkv';
    expect(posterPath(path)).toBe('/home/a/Videos/.meta/Some Film (2016).jpg');
    expect(backdropPath(path)).toBe('/home/a/Videos/.meta/Some Film (2016).backdrop.jpg');
    expect(sheetPath(path, 3)).toBe('/home/a/Videos/.meta/Some Film (2016).sheet-3.jpg');
    expect(filmOfPath(path).title).toBe('Some Film (2016)');
  });
});

describe('previewAt', () => {
  const previews = { interval: 10, cols: 10, rows: 10, width: 160, height: 90, sheets: 3 };

  it('counts across a sheet, then down, then on to the next', () => {
    expect(previewAt(previews, 0)).toEqual({ sheet: 0, x: 0, y: 0 });
    expect(previewAt(previews, 95)).toEqual({ sheet: 0, x: 9, y: 0 });
    expect(previewAt(previews, 100)).toEqual({ sheet: 0, x: 0, y: 1 });
    expect(previewAt(previews, 1000)).toEqual({ sheet: 1, x: 0, y: 0 });
  });

  it('stays on the sheets there are', () => {
    expect(previewAt(previews, 99999).sheet).toBe(2);
    expect(previewAt(previews, 99999)).toEqual({ sheet: 2, x: 9, y: 9 });
    expect(previewAt(previews, -5)).toEqual({ sheet: 0, x: 0, y: 0 });
  });
});
