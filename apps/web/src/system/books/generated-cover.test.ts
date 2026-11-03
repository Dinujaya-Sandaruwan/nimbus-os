import { describe, expect, it } from 'vitest';

import { generatedCover } from './generated-cover';

const svgOf = (url: string) => decodeURIComponent(url.slice(url.indexOf(',') + 1));

describe('generatedCover', () => {
  it('makes an SVG data URL in a book’s proportions', () => {
    const url = generatedCover('Quiet Rivers', 'Ana Field');
    expect(url.startsWith('data:image/svg+xml,')).toBe(true);
    const doc = new DOMParser().parseFromString(svgOf(url), 'image/svg+xml');
    const svg = doc.documentElement;
    expect(svg.tagName).toBe('svg');
    expect(Number(svg.getAttribute('height')) / Number(svg.getAttribute('width'))).toBe(1.5);
    expect(svg.textContent).toMatch(/Quiet\s*Rivers/);
    expect(svg.textContent).toContain('ANA FIELD');
  });

  it('always draws the same book the same way', () => {
    expect(generatedCover('Quiet Rivers', 'Ana Field')).toBe(
      generatedCover('Quiet Rivers', 'Ana Field'),
    );
  });

  it('gives different titles different looks', () => {
    const looks = new Set(
      ['Quiet Rivers', 'Paper Lanterns', 'The Long Field', 'Salt', 'North of Here', 'Ember'].map(
        (title) => /fill="(hsl[^"]+)"/.exec(svgOf(generatedCover(title)))?.[1],
      ),
    );
    expect(looks.size).toBeGreaterThan(3);
  });

  it('keeps markup in a title from becoming markup', () => {
    const svg = svgOf(generatedCover('<script>a & b</script>', 'O"Neil'));
    expect(svg).not.toContain('<script>');
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    expect(doc.querySelector('parsererror')).toBeNull();
    expect(doc.documentElement.textContent).toMatch(/a\s*&\s*b/);
  });

  it('copes with long titles and no author', () => {
    const svg = svgOf(generatedCover('word '.repeat(60)));
    expect(svg).toContain('…');
    expect(generatedCover('')).toContain('Untitled');
  });
});
