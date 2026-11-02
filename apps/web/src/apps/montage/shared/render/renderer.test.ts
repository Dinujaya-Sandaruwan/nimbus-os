import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Compositor } from './compositor';
import { FrameRenderer, type FrameRequest } from './renderer';

/** A compositor with nothing behind it, so rendering any frame on it throws. */
const brokenCompositor = (isContextLost: () => boolean) =>
  ({ gl: { isContextLost } }) as unknown as Compositor;

const flush = () =>
  new Promise((resolve) => {
    setTimeout(resolve);
  });

describe('FrameRenderer', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports a frame that fails on a live context', async () => {
    const report = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    new FrameRenderer(
      brokenCompositor(() => false),
      'test',
    ).show({} as FrameRequest);
    await flush();
    expect(report).toHaveBeenCalledOnce();
  });

  it('stays quiet when the monitor closes while a frame is rendering', async () => {
    const report = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const lost = vi.fn(() => true).mockReturnValueOnce(false);
    new FrameRenderer(brokenCompositor(lost), 'test').show({} as FrameRequest);
    await flush();
    expect(report).not.toHaveBeenCalled();
  });
});
