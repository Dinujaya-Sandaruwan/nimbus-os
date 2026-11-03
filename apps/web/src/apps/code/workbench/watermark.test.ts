import { describe, expect, it } from 'vitest';

import { markImage, watermarkCss } from './watermark';

describe('the mark in an empty editor', () => {
  it('replaces the large logo with a small one, in every theme', () => {
    const css = watermarkCss('url("mark")');
    expect(css).toContain('.letterpress');
    expect(css).toContain('background-image: none !important');
    expect(css).toContain('max-width: 44px !important');
    expect(css).toContain('mask: url("mark") center / contain no-repeat');
  });

  it('is an image that needs no other file', () => {
    expect(markImage()).toMatch(/^url\("data:image\/svg\+xml,%3Csvg/);
    expect(markImage()).not.toContain('<');
  });
});
