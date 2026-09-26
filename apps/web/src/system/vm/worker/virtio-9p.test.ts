import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { V86Emulator, V86VirtQueue } from './v86-internals';
import { pendingRequests, whenRequestsAnswered } from './virtio-9p';

/** A 9p queue with `taken` requests taken and `answered` of them answered. */
function fakeMachine(taken: number, answered: number) {
  const queue = {
    enabled: true,
    used_addr: 0x1000,
    avail_last_idx: taken & 0xffff,
    num_staged_replies: 0,
    answered: answered & 0xffff,
    used_get_idx() {
      return this.answered;
    },
  } satisfies V86VirtQueue & { answered: number };
  const machine = {
    v86: { cpu: { devices: { virtio_9p: { virtqueue: queue } } } },
  } as unknown as V86Emulator;
  return { machine, queue };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('pendingRequests', () => {
  it('counts requests taken but not answered, across the index wrapping', () => {
    expect(pendingRequests(fakeMachine(12, 12).machine)).toBe(0);
    expect(pendingRequests(fakeMachine(14, 12).machine)).toBe(2);
    expect(pendingRequests(fakeMachine(0x10001, 0xffff).machine)).toBe(2);
  });

  it('is zero before the guest has set up the queue', () => {
    const { machine, queue } = fakeMachine(3, 0);
    queue.used_addr = 0;
    expect(pendingRequests(machine)).toBe(0);
  });
});

describe('whenRequestsAnswered', () => {
  it('resolves once the outstanding requests are answered', async () => {
    const { machine, queue } = fakeMachine(5, 4);
    let done = false;
    void whenRequestsAnswered(machine, 0, 1000).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(50);
    expect(done).toBe(false);
    queue.answered = 5;
    await vi.advanceTimersByTimeAsync(50);
    expect(done).toBe(true);
  });

  it('does not wait for requests lost before the machine was restored', async () => {
    const { machine, queue } = fakeMachine(7, 5);
    let done = false;
    void whenRequestsAnswered(machine, 1, 1000).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(50);
    expect(done).toBe(false);
    queue.answered = 6;
    await vi.advanceTimersByTimeAsync(50);
    expect(done).toBe(true);
  });

  it('gives up after the timeout', async () => {
    const { machine } = fakeMachine(5, 4);
    const wait = expect(whenRequestsAnswered(machine, 0, 100)).rejects.toThrow(/files to load/);
    await vi.advanceTimersByTimeAsync(200);
    await wait;
  });
});
