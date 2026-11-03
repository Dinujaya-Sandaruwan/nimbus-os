import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { MARK, SINHALA_NAME, WORDMARK } from './logo-paths';
import { PepolGlyph, PepolLockup, PepolLogo } from './PepolLogo';

afterEach(cleanup);

describe('the logo', () => {
  it('is named for screen readers and takes the colour around it', () => {
    const { container } = render(<PepolLogo size={40} />);
    expect(screen.getByRole('img', { name: 'Pepol OS' })).toBeTruthy();
    expect(container.querySelector('path')?.getAttribute('fill')).toBe('currentColor');
  });

  it('sits in a square without stretching the papaya', () => {
    render(<PepolLogo size={40} />);
    const logo = screen.getByRole('img');
    expect(logo.getAttribute('width')).toBe('40');
    expect(logo.getAttribute('height')).toBe('40');
    const [, , width, height] = (logo.getAttribute('viewBox') ?? '').split(' ').map(Number);
    expect(width).toBe(height);
  });

  it('keeps the glyph tight to the shape at the height asked for', () => {
    render(<PepolGlyph size={MARK.height / 10} />);
    const glyph = screen.getByRole('img');
    expect(Number(glyph.getAttribute('width'))).toBeCloseTo(MARK.width / 10);
  });

  it('draws the lockup with all its pieces inside the frame', () => {
    const { container } = render(<PepolLockup size={200} />);
    expect(container.querySelectorAll('path')).toHaveLength(3);
    const box = (screen.getByRole('img').getAttribute('viewBox') ?? '').split(' ').map(Number);
    expect(box[2]).toBe(WORDMARK.width);
    expect(box[3]).toBe(SINHALA_NAME.y + SINHALA_NAME.height - MARK.y);
  });
});
