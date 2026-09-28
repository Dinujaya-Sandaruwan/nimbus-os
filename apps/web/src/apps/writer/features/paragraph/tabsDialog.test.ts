import { describe, expect, it } from 'vitest';

import type { TabStop } from '../../shared/model/types';

import { applyDraft, clearAll, clearStop, directTabs, EMPTY_DRAFT, setStop } from './tabsDialog';

const stop = (pos: number, align: TabStop['align'] = 'left'): TabStop => ({
  pos,
  align,
  leader: 'none',
});

describe('the Tabs dialog', () => {
  it('sets, changes and clears stops, keeping the ones it doesn’t touch', () => {
    const had = [stop(72), stop(144)];
    let draft = setStop(EMPTY_DRAFT, stop(108, 'right'));
    draft = setStop(draft, stop(144, 'center'));
    draft = clearStop(draft, 72);
    expect(applyDraft(had, draft)).toEqual([stop(108, 'right'), stop(144, 'center')]);
    // Another paragraph with other stops keeps its own.
    expect(applyDraft([stop(36)], draft)).toEqual([
      stop(36),
      stop(108, 'right'),
      stop(144, 'center'),
    ]);
  });

  it('sets a stop again after clearing it, and clears one it set', () => {
    const cleared = clearStop(EMPTY_DRAFT, 72);
    expect(applyDraft([stop(72)], setStop(cleared, stop(72, 'right')))).toEqual([
      stop(72, 'right'),
    ]);
    expect(applyDraft([], clearStop(setStop(EMPTY_DRAFT, stop(50)), 50))).toEqual([]);
  });

  it('clears every stop with Clear All', () => {
    expect(applyDraft([stop(72), stop(36)], clearAll([stop(72)]))).toEqual([]);
  });

  it('stores only what differs from the style, clearing the style’s stops it drops', () => {
    const styled = [stop(72), stop(144)];
    expect(directTabs(styled, styled)).toBeNull();
    expect(directTabs(undefined, [])).toBeNull();
    expect(directTabs(styled, [stop(72, 'right'), stop(200)])).toEqual([
      stop(72, 'right'),
      { ...stop(144), clear: true },
      stop(200),
    ]);
  });
});
