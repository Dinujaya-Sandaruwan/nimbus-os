import { describe, expect, it } from 'vitest';

import { proxyName, proxySize } from './proxy';

describe('proxy files', () => {
  it('names a proxy after its file', () => {
    expect(proxyName('Beach day.mov')).toBe('Beach day_Proxy.mp4');
    expect(proxyName('Beach day.mov', 2)).toBe('Beach day_Proxy 2.mp4');
  });

  it('shrinks big pictures to 1280 wide in even pixels, and never enlarges', () => {
    expect(proxySize(3840, 2160)).toEqual({ width: 1280, height: 720 });
    expect(proxySize(1080, 1920)).toEqual({ width: 1080, height: 1920 });
    expect(proxySize(4096, 1716)).toEqual({ width: 1280, height: 536 });
    expect(proxySize(641, 361)).toEqual({ width: 640, height: 360 });
  });
});
