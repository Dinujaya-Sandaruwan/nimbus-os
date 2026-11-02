import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { OFFICE_THEME } from '@/components/office/theme';

import { GALLERY_OPTIONS } from './galleryOptions';
import { StyleThumbnail } from './StyleThumbnail';

afterEach(cleanup);

/** The top-left corners of the cells a thumbnail fills in a colour. */
function filled(container: HTMLElement, color: string) {
  const d = container.querySelector(`path[fill="${color}"]`)?.getAttribute('d') ?? '';
  return [...d.matchAll(/M(\d+) (\d+)h/g)].map((match) => `${match[1] ?? ''},${match[2] ?? ''}`);
}

describe('StyleThumbnail', () => {
  it('fills the header in the accent and bands the rows', () => {
    const { container } = render(
      <StyleThumbnail name="TableStyleMedium2" options={GALLERY_OPTIONS} theme={OFFICE_THEME} />,
    );
    expect(filled(container, '#4472c4')).toEqual(['0,0', '14,0', '28,0', '42,0']);
    expect(filled(container, '#DAE3F3').slice(0, 4)).toEqual(['0,8', '14,8', '28,8', '42,8']);
  });

  it('draws None as plain cells', () => {
    const { container } = render(
      <StyleThumbnail name={null} options={GALLERY_OPTIONS} theme={OFFICE_THEME} />,
    );
    expect(container.querySelectorAll('path:not([fill="none"])')).toHaveLength(0);
    expect(container.querySelectorAll('path').length).toBeGreaterThan(0);
  });
});
