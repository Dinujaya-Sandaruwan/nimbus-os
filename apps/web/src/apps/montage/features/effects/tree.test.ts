import { describe, expect, it } from 'vitest';

import type { EffectPreset } from '../../shared/edit/presets';
import { allEffects } from '../../shared/effects/registry';
import { allTransitions } from '../../shared/transitions/registry';
import { effectTree } from './tree';

const tree = (query?: string, favourites?: string[], presets?: EffectPreset[]) =>
  effectTree(allEffects(), allTransitions(), query, favourites, presets);

const preset = (id: string, name: string): EffectPreset => ({
  id,
  name,
  category: 'video',
  type: 'scale',
  effects: [],
});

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

  it('puts the favourites first, by name, and searches them too', () => {
    const liked = ['transition:cross-dissolve', 'effect:gaussian-blur', 'effect:gone'];
    const [first] = tree('', liked);
    expect(first?.name).toBe('Favourites');
    expect(first?.entries.map((e) => [e.kind, e.name])).toEqual([
      ['transition', 'Cross Dissolve'],
      ['effect', 'Gaussian Blur'],
    ]);
    expect(tree('gauss', liked).map((f) => [f.id, f.entries.length])).toEqual([
      ['favourites', 1],
      ['video', 0],
    ]);
    expect(tree('', ['effect:gone'])[0]?.id).toBe('audio');
  });

  it('puts saved presets in a folder after the favourites, found by name', () => {
    const presets = [preset('b', 'Slow Zoom'), preset('a', 'Fade Up')];
    const folders = tree('', ['effect:gaussian-blur'], presets);
    expect(folders.slice(0, 2).map((f) => f.id)).toEqual(['favourites', 'presets']);
    expect(folders[1]?.entries).toEqual([
      { kind: 'preset', category: 'video', type: 'a', name: 'Fade Up' },
      { kind: 'preset', category: 'video', type: 'b', name: 'Slow Zoom' },
    ]);
    expect(tree('zoom', [], presets)[0]?.entries.map((e) => e.name)).toEqual(['Slow Zoom']);
    expect(tree('', [], []).some((f) => f.id === 'presets')).toBe(false);
  });
});
