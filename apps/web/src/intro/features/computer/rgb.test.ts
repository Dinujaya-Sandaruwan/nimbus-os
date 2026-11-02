import { Color, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';

import type { DeskLights } from './deskLights';
import { BOOT, createRgb, lit, roomHue, surge } from './rgb';
import type { Tower } from './tower';

describe('the boot lights', () => {
  it('has every part on within a third of a second of the press', () => {
    const lastOn = Math.max(
      BOOT.pump,
      BOOT.gpu,
      BOOT.ram + 3 * BOOT.ramStep,
      BOOT.fan + 5 * BOOT.fanStep,
      BOOT.peripherals,
    );
    expect(lit(lastOn + 0.1, lastOn)).toBe(1);
    expect(lastOn + 0.1).toBeLessThan(0.35);
    expect(BOOT.frontTo).toBeLessThan(0.35);
  });

  it('lights the first part on the first frame after the press', () => {
    // The clock starts 60 ms in, and a frame is at most about another 17 ms away.
    expect(lit(0.06, BOOT.pump)).toBeGreaterThan(0.8);
  });

  it('starts bright and eases down to steady', () => {
    expect(surge(0)).toBeGreaterThan(1.5);
    expect(surge(0.3)).toBeLessThan(surge(0));
    expect(surge(BOOT.monitor)).toBe(1);
  });

  it('stays on the lit PC about two seconds, long enough to see it', () => {
    expect(BOOT.done).toBeGreaterThanOrEqual(1.8);
    expect(BOOT.done).toBeLessThanOrEqual(2.2);
    expect(BOOT.monitor).toBeLessThan(BOOT.done);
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

describe('the PC under the cursor', () => {
  const part = () => new MeshBasicMaterial({ color: '#000000' });
  const brightness = (material: MeshBasicMaterial) =>
    material.color.r + material.color.g + material.color.b;
  const strip = () => ({ paint: vi.fn() });

  function build() {
    const fan = { ring: part(), glow: part() };
    const mat = part();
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
      edge: strip(),
      edgeGlow: strip(),
      mat,
      matGlow: part(),
      bias: part(),
      wash: part(),
      under: part(),
      deskPool: part(),
    } as unknown as DeskLights;
    const peripherals = { backlight: new MeshStandardMaterial(), strips: [] };
    return {
      rgb: createRgb(tower, peripherals, room),
      fan,
      mat,
      tower,
      room: room as unknown as { wash: MeshBasicMaterial },
    };
  }

  it('stirs the fans and the inside of the case and nothing else', () => {
    const { rgb, fan, mat, tower } = build();
    rgb.paint(0, 0, 1, 0.5);
    expect(brightness(fan.glow)).toBeGreaterThan(0);
    expect(brightness(tower.interior.board)).toBeGreaterThan(0);
    expect(tower.caseLight.intensity).toBeGreaterThan(0);
    expect(brightness(mat)).toBeLessThan(0.1);
  });

  it('goes fully dark again when the cursor leaves', () => {
    const { rgb, fan, tower } = build();
    rgb.paint(0, 0, 1, 0.5);
    rgb.paint(0, 0, 1, 0);
    expect(brightness(fan.glow)).toBe(0);
    expect(tower.caseLight.intensity).toBe(0);
  });

  it('dims the glow on the room in a bright room, not the fans', () => {
    const { rgb, fan, room } = build();
    rgb.paint(0.3, 0, 1);
    const ring = brightness(fan.ring);
    const wash = brightness(room.wash);
    rgb.setRoomLight(0.25);
    rgb.paint(0.3, 0, 1);
    expect(brightness(room.wash)).toBeCloseTo(wash * 0.25);
    expect(brightness(fan.ring)).toBeCloseTo(ring);
  });

  it('is as bright as the stir at most, well under the press', () => {
    const { rgb, fan } = build();
    rgb.paint(0, 0, 1, 0.25);
    const stirred = brightness(fan.glow);
    rgb.paint(0.3, 0, 1);
    expect(brightness(fan.glow)).toBeGreaterThan(stirred * 3);
  });
});
