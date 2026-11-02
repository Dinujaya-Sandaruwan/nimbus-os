import { Group, SpotLight } from 'three';
import { afterEach, describe, expect, it } from 'vitest';

import {
  classifyGpu,
  lowerTier,
  rememberedTier,
  rememberTier,
  resizeShadows,
  sizeShadow,
  type DeviceHints,
  tierBelow,
  tierSettings,
} from './quality';

const desktop: DeviceHints = { cores: 8, memory: 8, handheld: false };

describe('classifyGpu', () => {
  it.each([
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)', 'high'],
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'high'],
    ['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'medium'],
    ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'medium'],
    ['ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'medium'],
    ['ANGLE (Intel, Intel(R) HD Graphics 4000 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'low'],
    ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)', 'low'],
    ['llvmpipe (LLVM 15.0.7, 256 bits)', 'low'],
    ['Mali-G52', 'low'],
    ['Adreno (TM) 540', 'low'],
  ])('%s is %s', (gpu, tier) => {
    expect(classifyGpu(gpu, desktop)).toBe(tier);
  });

  it('weighs cores, memory and handhelds too', () => {
    const gpu = 'NVIDIA GeForce GTX 1650';
    expect(classifyGpu(gpu, { ...desktop, cores: 4 })).toBe('medium');
    expect(classifyGpu(gpu, { ...desktop, memory: 4 })).toBe('medium');
    expect(classifyGpu(gpu, { ...desktop, memory: 2 })).toBe('low');
    expect(classifyGpu(gpu, { ...desktop, handheld: true })).toBe('low');
    expect(classifyGpu(gpu, { cores: 8, handheld: false })).toBe('high');
  });
});

describe('tierSettings', () => {
  it('keeps high exactly as designed', () => {
    expect(tierSettings('high', 2, 16)).toMatchObject({
      pixelRatio: 2,
      minPixelRatio: 1,
      keyShadowSize: 2048,
      lampShadowSize: 1024,
      msaa: 4,
      motionMsaa: 4,
      ao: true,
      bloom: true,
      anisotropy: 8,
      mirror: true,
      mirrorMsaa: 4,
      singleChain: false,
      lightSetsAhead: true,
      maxTextureSize: 0,
    });
  });

  it('drops more on each tier down, never turning shadows off', () => {
    const [high, medium, low] = (['high', 'medium', 'low'] as const).map((tier) =>
      tierSettings(tier, 2, 16),
    );
    for (const [better, worse] of [
      [high, medium],
      [medium, low],
    ] as const) {
      expect(worse!.pixelRatio).toBeLessThan(better!.pixelRatio);
      expect(worse!.minPixelRatio).toBeLessThan(better!.minPixelRatio);
      expect(worse!.anisotropy).toBeLessThan(better!.anisotropy);
      expect(worse!.shadows).toBe(true);
    }
    expect(low).toMatchObject({ ao: false, mirror: false, msaa: 0, singleChain: true });
  });
});

describe('remembered tier', () => {
  afterEach(() => window.localStorage.clear());

  it('comes back for the same GPU only', () => {
    expect(rememberedTier('A')).toBeNull();
    rememberTier('medium', 'A');
    expect(rememberedTier('A')).toBe('medium');
    expect(rememberedTier('B')).toBeNull();
  });

  it('ignores anything unreadable', () => {
    window.localStorage.setItem('nimbus-intro:quality', '{oops');
    expect(rememberedTier('A')).toBeNull();
    window.localStorage.setItem('nimbus-intro:quality', '{"tier":"ultra","gpu":"A"}');
    expect(rememberedTier('A')).toBeNull();
  });

  it('picks the lower of two tiers', () => {
    expect(lowerTier('high', 'medium')).toBe('medium');
    expect(lowerTier('low', 'high')).toBe('low');
  });

  it('steps down one tier at a time, to nothing below low', () => {
    expect(tierBelow('high')).toBe('medium');
    expect(tierBelow('medium')).toBe('low');
    expect(tierBelow('low')).toBeNull();
  });
});

describe('shadow sizes', () => {
  it('resizes tagged shadow maps to a cheaper tier', () => {
    const high = tierSettings('high', 2, 16);
    const low = tierSettings('low', 2, 16);
    const key = new SpotLight();
    const lamp = new SpotLight();
    const untagged = new SpotLight();
    sizeShadow(key, 'key', high);
    sizeShadow(lamp, 'lamp', high);
    const root = new Group().add(key, lamp, untagged);
    expect(resizeShadows(root, high)).toBe(false);
    expect(resizeShadows(root, low)).toBe(true);
    expect(key.shadow.mapSize.x).toBe(low.keyShadowSize);
    expect(lamp.shadow.mapSize.x).toBe(low.lampShadowSize);
    expect(key.shadow.needsUpdate).toBe(true);
    expect(untagged.shadow.mapSize.x).toBe(512);
  });
});
