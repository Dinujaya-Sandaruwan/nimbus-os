import { describe, expect, it } from 'vitest';

import { fixture } from '../edit/testing';
import { sequenceDuration } from '../model/lookup';
import { createMontageStore } from '../store/store';
import { deckFor, parkFrame, playEnd, setDeckFrame, shuttleRate } from './player';

describe('shuttleRate', () => {
  it('doubles up to 8× in the same direction', () => {
    expect(shuttleRate(0, 1)).toBe(1);
    expect(shuttleRate(1, 1)).toBe(2);
    expect(shuttleRate(4, 1)).toBe(8);
    expect(shuttleRate(8, 1)).toBe(8);
    expect(shuttleRate(-2, -1)).toBe(-4);
  });

  it('starts over at normal speed on turning round', () => {
    expect(shuttleRate(4, -1)).toBe(-1);
    expect(shuttleRate(-8, 1)).toBe(1);
  });
});

describe('decks', () => {
  it('play the active sequence in the Program monitor', () => {
    const { project, sequence } = fixture();
    const store = createMontageStore(project, null, 'Test');
    store.setState({ activeSequenceId: sequence.id });
    setDeckFrame(store, 'program', 42);
    expect(deckFor(store.getState(), 'program')).toMatchObject({ frame: 42 });
  });

  it('play subclips from their own start in the Source monitor', () => {
    const { project, media } = fixture();
    const sub = { ...media, range: { start: 4, end: 8 }, inPoint: 5, outPoint: null };
    const store = createMontageStore(
      { ...project, items: { ...project.items, [media.id]: sub } },
      null,
      'Test',
    );
    store.setState({ source: { itemId: media.id, time: 4 } });
    const deck = deckFor(store.getState(), 'source');
    expect(deck?.frame).toBe(0);
    const fps = (deck?.sequence.rate.num ?? 0) / (deck?.sequence.rate.den ?? 1);
    expect(deck?.inPoint).toBe(Math.round(fps));
    setDeckFrame(store, 'source', fps * 2);
    expect(store.getState().source.time).toBeCloseTo(6);
  });
});

describe('playEnd', () => {
  const { sequence } = fixture();
  const deck = { sequence, frame: 0, inPoint: 10, outPoint: 20 };

  it('stops a loop on its exclusive out point', () => {
    expect(playEnd(deck, true)).toBe(20);
  });

  it('plays to the end when not looping or unmarked', () => {
    const length = Math.max(1, sequenceDuration(sequence));
    expect(playEnd({ ...deck, outPoint: null }, true)).toBe(length);
    expect(playEnd(deck, false)).toBe(length);
  });
});

describe('parkFrame', () => {
  it('leaves the Program playhead after the last frame and the Source on it', () => {
    expect(parkFrame('program', 120)).toBe(120);
    expect(parkFrame('source', 120)).toBe(119);
  });
});
