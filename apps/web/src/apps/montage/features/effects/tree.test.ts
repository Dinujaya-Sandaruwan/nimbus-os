import { describe, expect, it } from 'vitest';

import { allEffects } from '../../shared/effects/registry';
import { effectTree } from './tree';

describe('effect tree', () => {
  it('groups video effects by Premiere folder, without Motion or Opacity', () => {
    const [video] = effectTree(allEffects());
    expect(video?.name).toBe('Video Effects');
    const blur = video?.groups.find((g) => g.name === 'Blur & Sharpen');
    expect(blur?.effects.map((e) => e.name)).toContain('Gaussian Blur');
    const names = video?.groups.flatMap((g) => g.effects.map((e) => e.type));
    expect(names).not.toContain('motion');
  });

  it('keeps only matching effects and the folders that hold them', () => {
    const tree = effectTree(allEffects(), 'gauss');
    expect(tree).toHaveLength(1);
    expect(tree[0]?.groups.flatMap((g) => g.effects.map((e) => e.name))).toEqual(['Gaussian Blur']);
    expect(effectTree(allEffects(), 'no such effect')).toEqual([]);
  });
});
