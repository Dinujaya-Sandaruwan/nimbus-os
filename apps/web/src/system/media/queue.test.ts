import { describe, expect, it } from 'vitest';

import { nextPosition, playOrder, previousPosition, nextPass, reorderForShuffle } from './queue';

describe('playOrder', () => {
  it('plays in sequence without shuffle', () => {
    expect(playOrder(4, 2, false)).toEqual([0, 1, 2, 3]);
  });

  it('shuffles every track exactly once, starting with the chosen one', () => {
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let start = 0; start < 6; start++) {
      const order = playOrder(6, start, true, random);
      expect(order[0]).toBe(start);
      expect([...order].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    }
  });

  it('handles tiny queues', () => {
    expect(playOrder(0, 0, true)).toEqual([]);
    expect(playOrder(1, 0, true)).toEqual([0]);
  });
});

describe('nextPosition', () => {
  it('moves forward and stops at the end without repeat', () => {
    expect(nextPosition(0, 3, 'off', true)).toBe(1);
    expect(nextPosition(2, 3, 'off', true)).toBeNull();
    expect(nextPosition(2, 3, 'off', false)).toBeNull();
  });

  it('wraps around when repeating all', () => {
    expect(nextPosition(2, 3, 'all', true)).toBe(0);
  });

  it('repeats one song only when it ends by itself', () => {
    expect(nextPosition(1, 3, 'one', true)).toBe(1);
    expect(nextPosition(1, 3, 'one', false)).toBe(2);
  });

  it('has nowhere to go in an empty queue', () => {
    expect(nextPosition(0, 0, 'all', true)).toBeNull();
  });
});

describe('previousPosition', () => {
  it('restarts a song that has been playing for a while', () => {
    expect(previousPosition(2, 3, 'off', 12)).toBe('restart');
  });

  it('goes to the previous song near the start', () => {
    expect(previousPosition(2, 3, 'off', 1)).toBe(1);
    expect(previousPosition(0, 3, 'off', 1)).toBe('restart');
    expect(previousPosition(0, 3, 'all', 1)).toBe(2);
  });
});

describe('nextPass', () => {
  it('plays everything once more without opening on the last song', () => {
    for (let seed = 0; seed < 50; seed++) {
      let value = seed / 50;
      const random = () => (value = (value * 7.13 + 0.37) % 1);
      const pass = nextPass([2, 0, 3, 1], random);
      expect([...pass].sort()).toEqual([0, 1, 2, 3]);
      expect(pass[0]).not.toBe(1);
    }
  });

  it('copes with one song and with songs seen twice', () => {
    expect(nextPass([4])).toEqual([4]);
    expect([...nextPass([1, 2, 1, 2])].sort()).toEqual([1, 2]);
  });
});

describe('reorderForShuffle', () => {
  it('keeps the song playing first and leaves removed songs out', () => {
    const { order, position } = reorderForShuffle([3, 1, 4], 1, true);
    expect(position).toBe(0);
    expect(order[0]).toBe(1);
    expect([...order].sort()).toEqual([1, 3, 4]);
  });

  it('goes back to the queue order when turned off', () => {
    expect(reorderForShuffle([3, 1, 4, 3], 2, false)).toEqual({ order: [1, 3, 4], position: 2 });
  });
});
