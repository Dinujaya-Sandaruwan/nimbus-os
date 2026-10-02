import { describe, expect, it } from 'vitest';

import { patchMarks, directRun } from './runs';
import { WORD_ART, wordArtPatch } from './textEffects';

describe('WordArt styles', () => {
  it('lists Word’s fifteen, each named for what it draws', () => {
    expect(WORD_ART).toHaveLength(15);
    expect(new Set(WORD_ART.map((style) => style.label)).size).toBe(15);
    for (const { label, run } of WORD_ART) {
      expect(label.includes('Outline')).toBe(run.textOutline !== undefined);
      expect(label.includes('Glow')).toBe(run.glow !== undefined);
      expect(label.includes('Shadow')).toBe(run.shadow !== undefined);
    }
  });

  it('replace the last style’s effects rather than adding to them', () => {
    const [shadowed, , glowing] = WORD_ART;
    if (!shadowed || !glowing) throw new Error('no styles');
    const first = patchMarks([], wordArtPatch(glowing), {});
    expect(directRun(patchMarks(first, wordArtPatch(shadowed), {}))).toEqual(shadowed.run);
  });
});
