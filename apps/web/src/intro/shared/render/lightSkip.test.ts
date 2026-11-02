import { ShaderChunk } from 'three';
import { describe, expect, it } from 'vitest';

import { skipUnreachedLights } from './lightSkip';

const count = (text: string, part: string): number => text.split(part).length - 1;

describe('skipUnreachedLights', () => {
  it('guards every punctual light and its shadow lookup', () => {
    const before = ShaderChunk.lights_fragment_begin;
    skipUnreachedLights();
    const after = ShaderChunk.lights_fragment_begin;
    const direct = count(before, 'RE_Direct( directLight,');
    expect(direct).toBe(4);
    expect(count(after, 'if ( LIGHT_REACHES( directLight ) ) RE_Direct( directLight,')).toBe(
      direct,
    );
    expect(count(after, '( LIGHT_REACHES( directLight ) && receiveShadow )')).toBe(4);
    expect(after).not.toContain('( directLight.visible && receiveShadow )');
    // Defined once, after the normal it tests.
    expect(count(after, '#define LIGHT_REACHES')).toBe(2);
    expect(after.indexOf('#define LIGHT_REACHES')).toBeGreaterThan(
      after.indexOf('vec3 geometryNormal'),
    );
    // Area lights and the rest of the chunk are left alone.
    expect(count(after, 'RE_Direct_RectArea')).toBe(count(before, 'RE_Direct_RectArea'));
  });

  it('patches only once', () => {
    skipUnreachedLights();
    const once = ShaderChunk.lights_fragment_begin;
    skipUnreachedLights();
    expect(ShaderChunk.lights_fragment_begin).toBe(once);
  });
});
