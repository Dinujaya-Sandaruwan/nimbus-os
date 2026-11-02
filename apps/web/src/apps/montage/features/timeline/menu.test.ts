import { describe, expect, it } from 'vitest';

import { putSequence } from '../../shared/edit/sequence';
import { fixture } from '../../shared/edit/testing';
import type { PanelId } from '../../shared/panels';
import { createMontageStore } from '../../shared/store/store';
import { clipMenu } from './menu';

function speedEntryOffWith(panel: PanelId, selected: boolean) {
  const { project, clip, build } = fixture();
  const placed = clip('a', 0, 60);
  const sequence = build([[placed]]);
  const store = createMontageStore(putSequence(project, sequence), null, 'Test');
  store.getState().openSequence(sequence.id);
  store.getState().set({ focusedPanel: panel, selectedClips: selected ? [placed.id] : [] });
  const entry = clipMenu(store).entries.find((e) => 'label' in e && e.label === 'Speed/Duration…');
  return entry && 'disabled' in entry ? entry.disabled : undefined;
}

describe('Clip menu', () => {
  it('stays on for the selected clips while a panel working on them has the focus', () => {
    for (const panel of ['timeline', 'effects', 'effect-controls', 'lumetri-color'] as const) {
      expect(speedEntryOffWith(panel, true), panel).toBe(false);
    }
  });

  it('leaves the keys to panels with a selection of their own', () => {
    for (const panel of ['project', 'media-browser', 'source'] as const) {
      expect(speedEntryOffWith(panel, true), panel).toBe(true);
    }
  });

  it('is off with no clip selected', () => {
    expect(speedEntryOffWith('timeline', false)).toBe(true);
  });
});
