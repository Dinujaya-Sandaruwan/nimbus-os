import { describe, expect, it, vi } from 'vitest';

import { Emitter } from './emitter';

describe('Emitter', () => {
  it('notifies listeners until they unsubscribe', () => {
    const emitter = new Emitter<{ ping: number }>();
    const listener = vi.fn();
    const off = emitter.on('ping', listener);
    emitter.emit('ping', 1);
    off();
    emitter.emit('ping', 2);
    expect(listener).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('supports one-shot listeners', () => {
    const emitter = new Emitter<{ ping: number }>();
    const listener = vi.fn();
    emitter.once('ping', listener);
    emitter.emit('ping', 1);
    emitter.emit('ping', 2);
    expect(listener).toHaveBeenCalledExactlyOnceWith(1);
  });
});
