import { describe, expect, it } from 'vitest';

import { allEffects } from '../../shared/effects/registry';
import { allTransitions } from '../../shared/transitions/registry';
import { effectTree } from './tree';

const tree = (query?: string) => effectTree(allEffects(), allTransitions(), query);

describe('effect tree', () => {
  it('lists the folders in Premiere’s order', () => {
    expect(tree().map((f) => f.name)).toEqual([
      'Audio Effects',
      'Audio Transitions',
      'Video Effects',
      'Video Transitions',
    ]);
  });

  it('groups video effects by Premiere folder, without Motion or Opacity', () => {
    const video = tree().find((f) => f.id === 'video');
    const blur = video?.groups.find((g) => g.name === 'Blur & Sharpen');
    expect(blur?.entries.map((e) => e.name)).toContain('Gaussian Blur');
    const names = video?.groups.flatMap((g) => g.entries.map((e) => e.type));
    expect(names).not.toContain('motion');
  });

  it('groups transitions and marks them as such', () => {
    const video = tree().find((f) => f.id === 'video-transitions');
    const dissolve = video?.groups.find((g) => g.name === 'Dissolve');
    expect(dissolve?.entries.find((e) => e.type === 'cross-dissolve')).toMatchObject({
      kind: 'transition',
      category: 'video',
      name: 'Cross Dissolve',
    });
  });

  it('keeps only matching entries and the folders that hold them', () => {
    const found = tree('gauss');
    expect(found).toHaveLength(1);
    expect(found[0]?.groups.flatMap((g) => g.entries.map((e) => e.name))).toEqual([
      'Gaussian Blur',
    ]);
    expect(tree('constant power').map((f) => f.id)).toEqual(['audio-transitions']);
    expect(tree('no such effect')).toEqual([]);
  });
});
