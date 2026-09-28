import { describe, expect, it } from 'vitest';

import { untilAborted } from './shared-request';

describe('untilAborted', () => {
  it('passes the result through', async () => {
    await expect(untilAborted(Promise.resolve(3), new AbortController().signal)).resolves.toBe(3);
    await expect(untilAborted(Promise.resolve(4))).resolves.toBe(4);
  });

  it('passes failures through', async () => {
    const failed = Promise.reject(new Error('offline'));
    await expect(untilAborted(failed, new AbortController().signal)).rejects.toThrow('offline');
  });

  it('stops waiting when its signal is aborted, leaving the request to others', async () => {
    let finish: (value: string) => void = () => undefined;
    const shared = new Promise<string>((resolve) => (finish = resolve));
    const first = new AbortController();
    const firstWait = untilAborted(shared, first.signal);
    const secondWait = untilAborted(shared, new AbortController().signal);

    first.abort();
    await expect(firstWait).rejects.toThrow();
    finish('feed');
    await expect(secondWait).resolves.toBe('feed');
  });

  it('rejects at once for a signal that was already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(untilAborted(new Promise(() => undefined), controller.signal)).rejects.toThrow();
  });
});
