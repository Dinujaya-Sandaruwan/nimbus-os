import { describe, expect, it } from 'vitest';

import { EQ_BANDS } from '../../shared/store';

import { applyPreset, bandLabel, EQ_PRESETS, withBand } from './presets';

describe('equalizer presets', () => {
  it('sets every band and has a unique name', () => {
    expect(new Set(EQ_PRESETS.map((p) => p.name)).size).toBe(EQ_PRESETS.length);
    for (const preset of EQ_PRESETS) expect(preset.bands).toHaveLength(EQ_BANDS);
  });

  it('switches the equalizer on and copies the bands when picked', () => {
    const preset = EQ_PRESETS[1]!;
    const applied = applyPreset(preset);
    expect(applied).toMatchObject({ enabled: true, preset: preset.name });
    expect(applied.bands).toEqual(preset.bands);
    expect(applied.bands).not.toBe(preset.bands);
  });

  it('forgets the preset once a band moves by hand', () => {
    const changed = withBand(EQ_PRESETS[0]!.bands, 3, 6);
    expect(changed.preset).toBeNull();
    expect(changed.bands[3]).toBe(6);
    expect(changed.bands).toHaveLength(EQ_BANDS);
  });

  it('shortens the frequencies', () => {
    expect(bandLabel(31)).toBe('31');
    expect(bandLabel(1000)).toBe('1k');
    expect(bandLabel(16000)).toBe('16k');
  });
});
