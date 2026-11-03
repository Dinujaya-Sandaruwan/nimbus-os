import { describe, expect, it, vi } from 'vitest';

import { startFilm } from './media';

function fakeVideo(refusal: string | null, page: unknown) {
  const play = vi
    .fn<() => Promise<void>>()
    .mockImplementationOnce(() =>
      refusal ? Promise.reject(new DOMException('no', refusal)) : Promise.resolve(),
    )
    .mockResolvedValue(undefined);
  return {
    play,
    video: { play, ownerDocument: { defaultView: page } } as unknown as HTMLVideoElement,
  };
}

const settle = () => new Promise((done) => setTimeout(done));

describe('startFilm', () => {
  it('brings the film back when a floating window may not start it', async () => {
    const listeners: (() => void)[] = [];
    const page = {
      addEventListener: (_: string, listener: () => void) => listeners.push(listener),
      close: vi.fn(() => listeners.forEach((listener) => listener())),
    };
    const { play, video } = fakeVideo('NotAllowedError', page);
    const cameBack = vi.fn();
    startFilm(video, cameBack);
    await settle();
    expect(page.close).toHaveBeenCalled();
    expect(play).toHaveBeenCalledTimes(2);
    expect(cameBack).toHaveBeenCalled();
  });

  it('leaves a refused film alone in the main window', async () => {
    const { play, video } = fakeVideo('NotAllowedError', window);
    const cameBack = vi.fn();
    startFilm(video, cameBack);
    await settle();
    expect(play).toHaveBeenCalledTimes(1);
    expect(cameBack).not.toHaveBeenCalled();
  });

  it('ignores a start cut short by loading something else', async () => {
    const page = { addEventListener: vi.fn(), close: vi.fn() };
    startFilm(fakeVideo('AbortError', page).video, vi.fn());
    await settle();
    expect(page.close).not.toHaveBeenCalled();
  });
});
