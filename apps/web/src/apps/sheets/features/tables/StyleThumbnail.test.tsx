import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { OFFICE_THEME } from '@/components/office/theme';

import { GALLERY_OPTIONS } from './galleryOptions';
import { StyleThumbnail } from './StyleThumbnail';

afterEach(cleanup);

describe('StyleThumbnail', () => {
  it('fills the header in the accent and bands the rows', () => {
    const { container } = render(
      <StyleThumbnail name="TableStyleMedium2" options={GALLERY_OPTIONS} theme={OFFICE_THEME} />,
    );
    const fills = [...container.querySelectorAll('g > rect')].map((rect) =>
      rect.getAttribute('fill'),
    );
    expect(fills.slice(0, 4)).toEqual(Array(4).fill('#4472c4'));
    expect(fills.slice(4, 8)).toEqual(Array(4).fill('#DAE3F3'));
  });

  it('draws None as plain cells', () => {
    const { container } = render(
      <StyleThumbnail name={null} options={GALLERY_OPTIONS} theme={OFFICE_THEME} />,
    );
    expect(container.querySelectorAll('g > rect')).toHaveLength(0);
  });
});
