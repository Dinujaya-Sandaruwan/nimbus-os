import { describe, expect, it } from 'vitest';

import { copyClips, pasteAttributes, pasteClips, removeAttributes } from './clipboard';
import { fixture, layout } from './testing';

describe('copy and paste', () => {
  it('pastes in the same shape at the playhead on the targeted tracks', () => {
    const { clip, build } = fixture();
    const v = clip('v', 10, 20, { linkId: 'L' });
    const a = clip('a', 10, 20, { linkId: 'L', kind: 'audio' });
    const t = clip('t', 20, 10);
    const sequence = build([[v], [t]], [[a]]);
    const board = copyClips(sequence, [v.id, a.id, t.id])!;
    const targets = { video: sequence.videoTracks[0]!.id, audio: sequence.audioTracks[1]!.id };
    const pasted = pasteClips(sequence, board, 50, targets, 'overwrite');
    expect(layout(pasted.sequence)).toEqual([
      ['v 10+20', 'v 50+20'],
      ['t 20+10', 't 60+10'],
      ['a 10+20'],
      ['a 50+20'],
    ]);
    expect(pasted.end).toBe(70);
    const [pv, pa] = [
      pasted.sequence.videoTracks[0]!.clips[1]!,
      pasted.sequence.audioTracks[1]!.clips[0]!,
    ];
    expect(pv.linkId).toBe(pa.linkId);
    expect(pv.linkId).not.toBe('L');
  });

  it('paste insert pushes clips along', () => {
    const { clip, build } = fixture();
    const v = clip('v', 0, 20);
    const sequence = build([[v, clip('w', 20, 20)]]);
    const board = copyClips(sequence, [v.id])!;
    const targets = { video: sequence.videoTracks[0]!.id, audio: null };
    expect(layout(pasteClips(sequence, board, 20, targets, 'insert').sequence)[0]).toEqual([
      'v 0+20',
      'v 20+20',
      'w 40+20',
    ]);
  });
});

describe('attributes', () => {
  it('pastes and removes built-in settings and effects', () => {
    const { project, clip, build } = fixture();
    const plain = clip('plain', 30, 30);
    const styled = clip('styled', 0, 30);
    const opacity = styled.effects.find((e) => e.type === 'opacity')!;
    styled.effects = [
      ...styled.effects.filter((e) => e !== opacity),
      { ...opacity, params: { ...opacity.params, opacity: { value: 50, keyframes: null } } },
      { id: 'blur', type: 'gaussian-blur', enabled: true, intrinsic: false, params: {}, masks: [] },
    ];
    const sequence = build([[styled, plain]]);
    const choice = { intrinsics: true, effects: true, speed: false };
    const pasted = pasteAttributes(sequence, styled, [plain.id], choice);
    const result = pasted.videoTracks[0]!.clips[1]!;
    expect(result.effects.map((e) => e.type)).toEqual([
      'motion',
      'opacity',
      'time-remap',
      'gaussian-blur',
    ]);
    expect(result.effects[1]!.params.opacity!.value).toBe(50);
    const cleared = removeAttributes(project, pasted, [plain.id]).videoTracks[0]!.clips[1]!;
    expect(cleared.effects.map((e) => e.type)).toEqual(['motion', 'opacity', 'time-remap']);
    expect(cleared.effects[1]!.params.opacity!.value).toBe(100);
  });
});
