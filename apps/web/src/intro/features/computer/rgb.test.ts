import { Color, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';

import type { DeskLights } from './deskLights';
import { BOOT, createRgb, crest, lit, roomHue } from './rgb';
import type { Tower } from './tower';

describe('the boot lights', () => {
  const lastFan = BOOT.fan + 5 * BOOT.fanStep;

  it('answers the press with the power ring alone', () => {
    expect(BOOT.fan).toBeGreaterThan(BOOT.blinks / 2);
    expect(lit(0.1, BOOT.fan, BOOT.fanFade)).toBe(0);
    expect(lit(0.1, BOOT.inside, BOOT.insideFade)).toBe(0);
  });

  it('starts climbing soon after, so the press is never left hanging', () => {
    expect(lit(0.5, BOOT.fan, BOOT.fanFade)).toBeGreaterThan(0);
  });

  it('comes on slowly, part by part, with the fans leading', () => {
    expect(lastFan + BOOT.fanFade).toBeGreaterThan(2);
    expect(BOOT.fan).toBeLessThan(BOOT.pump);
    expect(BOOT.pump).toBeLessThan(BOOT.trims);
    expect(lit(1, lastFan, BOOT.fanFade)).toBe(0);
    expect(lit(1, BOOT.fan, BOOT.fanFade)).toBeGreaterThan(0.5);
  });

  it('has every part fully on by the top of the climb', () => {
    const ends = [
      lastFan + BOOT.fanFade,
      BOOT.inside + BOOT.insideFade,
      BOOT.pump + BOOT.partFade,
      BOOT.ram + 3 * BOOT.ramStep + BOOT.partFade,
      BOOT.gpu + BOOT.partFade,
      BOOT.frontTo,
      BOOT.pools + BOOT.poolFade,
      BOOT.trims + BOOT.trimFade,
      BOOT.peripherals + BOOT.trimFade,
    ];
    expect(Math.max(...ends)).toBeLessThanOrEqual(BOOT.full);
    expect(BOOT.fansFull).toBeLessThanOrEqual(BOOT.full);
  });

  it('crests at the top of the climb and settles before the camera leaves', () => {
    expect(crest(0)).toBe(1);
    expect(crest(BOOT.full)).toBeGreaterThan(1.2);
    expect(crest(BOOT.full - 0.2)).toBeLessThan(crest(BOOT.full));
    expect(crest(BOOT.done)).toBe(1);
  });

  it('wakes the monitor once the PC is on and lets it be seen before moving on', () => {
    expect(BOOT.monitor).toBeGreaterThan(BOOT.full);
    expect(BOOT.monitor + BOOT.panelDelay + BOOT.panelFade).toBeLessThan(BOOT.done);
  });

  it('gets on with it: the camera leaves within five seconds', () => {
    expect(BOOT.done).toBeLessThanOrEqual(5);
  });
});

describe('the colours on the wall', () => {
  it('stays between cyan and pink, clear of the yellows that go olive by a warm lamp', () => {
    for (let hue = 0; hue < 1; hue += 0.01) {
      expect(roomHue(hue)).toBeGreaterThanOrEqual(0.5);
      expect(roomHue(hue)).toBeLessThanOrEqual(0.96);
    }
  });

  it('never jumps as the wave goes round', () => {
    for (let hue = 0; hue < 1; hue += 0.01) {
      expect(Math.abs(roomHue(hue + 0.01) - roomHue(hue))).toBeLessThan(0.02);
    }
    expect(roomHue(0)).toBeCloseTo(roomHue(0.9999), 2);
  });
});

describe('the lights on the PC', () => {
  const part = () => new MeshBasicMaterial({ color: '#000000' });
  const brightness = (material: MeshBasicMaterial) =>
    material.color.r + material.color.g + material.color.b;
  const strip = () => ({ paint: vi.fn() });
  /** What a fan's rings were last painted, and the light they throw. */
  const fanLevels = (fan: { light: { paint: ReturnType<typeof vi.fn> } }) => {
    const [, ring, glow] = fan.light.paint.mock.lastCall as [number, number, number];
    return { ring, glow };
  };

  function build() {
    const fan = { light: { paint: vi.fn() } };
    const tower = {
      fans: [fan],
      ram: [],
      pump: part(),
      gpu: part(),
      front: strip(),
      trims: [],
      interior: { board: part(), shroud: part() },
      caseLight: { color: new Color(), intensity: 0 },
    } as unknown as Tower;
    const room = {
      bias: part(),
      wash: part(),
    } as unknown as DeskLights;
    const peripherals = { backlight: new MeshStandardMaterial(), strips: [] };
    return {
      rgb: createRgb(tower, peripherals, room),
      fan,
      tower,
      room: room as unknown as { wash: MeshBasicMaterial },
    };
  }

  it('stays fully dark until the press', () => {
    const { rgb, fan, tower } = build();
    rgb.paint(0, 0, 1);
    expect(fanLevels(fan)).toEqual({ ring: 0, glow: 0 });
    expect(tower.caseLight.intensity).toBe(0);
  });

  it('dims the glow on the room in a bright room, not the fans', () => {
    const { rgb, fan, room } = build();
    rgb.paint(BOOT.done, 0, 1);
    const { ring } = fanLevels(fan);
    const wash = brightness(room.wash);
    rgb.setRoomLight(0.25);
    rgb.paint(BOOT.done, 0, 1);
    expect(brightness(room.wash)).toBeCloseTo(wash * 0.25);
    expect(fanLevels(fan).ring).toBeCloseTo(ring);
  });
});
