import { describe, expect, it } from 'vitest';

import { generatedAccent, generatedCover, wrapTitle } from './generated';

const decode = (uri: string) => decodeURIComponent(uri.replace('data:image/svg+xml,', ''));

describe('generatedCover', () => {
  it('draws the same square cover for the same names', () => {
    const cover = generatedCover('Night Drive', 'Pepol Ensemble');
    expect(cover).toBe(generatedCover('Night Drive', 'Pepol Ensemble'));
    expect(cover).not.toBe(generatedCover('Morning Drive', 'Pepol Ensemble'));
    expect(decode(cover)).toContain('viewBox="0 0 600 600"');
    expect(decode(cover)).toContain('Night Drive');
  });

  it('cannot be broken by names with markup in them', () => {
    const svg = decode(generatedCover('<script>&"\'', 'A & B'));
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&#60;script&#62;');
  });

  it('keeps Sinhala titles', () => {
    expect(decode(generatedCover('ගජගා', ''))).toContain('ගජගා');
  });

  it('copes with an empty title', () => {
    expect(decode(generatedCover('', ''))).toContain('Untitled');
  });

  it('has an accent colour for the same names', () => {
    expect(generatedAccent('a', 'b')).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('wrapTitle', () => {
  it('wraps long titles and marks anything cut off', () => {
    expect(wrapTitle('One Two')).toEqual(['One Two']);
    const lines = wrapTitle('A very long title that goes on and on and on and on', 12, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1]?.endsWith('…')).toBe(true);
  });
});
