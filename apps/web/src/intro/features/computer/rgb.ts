import { type MeshBasicMaterial, type MeshStandardMaterial } from 'three';

import type { Tower } from './tower';

/**
 * When each part of the build comes on, in seconds after the button is
 * pressed. The boot is staged so it can be watched: the ring blinks, the fans
 * spin up, then the lights come on part by part (pump, RAM stick by stick,
 * graphics card, the fans one by one, the front strips filling upward, the
 * keyboard and mouse), all in one cool boot colour. Then the colours spread
 * into a slow rainbow wave climbing the case and the monitor wakes.
 */
export const BOOT = {
  /** The power ring blinks twice to show the press took. */
  blinks: 0.7,
  fansSpin: 0.3,
  fansFull: 2.3,
  pump: 0.75,
  ram: 1.1,
  ramStep: 0.17,
  gpu: 1.9,
  fan: 2.3,
  fanStep: 0.14,
  frontFrom: 3.0,
  frontTo: 3.6,
  peripherals: 3.45,
  settleFrom: 3.7,
  settleTo: 4.7,
  /** The POST beep; the panel wakes just after it. */
  monitor: 4.0,
  /** The show is over and the camera may move on. */
  done: 4.9,
} as const;

/** How long a part takes to come on: quick, like a controller switching it on, but not a hard pop. */
const FADE_IN = 0.2;
/** The one colour everything lights in during the boot, before the rainbow. */
const BOOT_HUE = 0.55;
const SATURATION = 0.9;
const LIGHTNESS = 0.55;
/** How far round the colour wheel the wave spans from the bottom of the case to the top. */
const WAVE_SPAN = 0.55;
/** Turns per second the wave climbs through the colours. */
const WAVE_SPEED = 0.07;
/** Brightest the front strips are drawn at night, like the fan rings: clear, short of blooming. */
const FRONT_GLOW = 0.6;
/** Where each fan sits up the case, 0 at the floor to 1 at the roof, for the wave. */
const FAN_HEIGHT = [0.2, 0.45, 0.7, 0.95, 0.95, 0.75];
const RAM_HEIGHT = 0.72;
const PUMP_HEIGHT = 0.8;
const GPU_HEIGHT = 0.45;
const CASE_LIGHT_HEIGHT = 0.6;
const GLOW_HEIGHT = 0.4;

const smooth = (t: number) => {
  const c = Math.min(Math.max(t, 0), 1);
  return c * c * (3 - 2 * c);
};

/** 0 before `at` seconds, easing up to 1 over `fade`. */
export function lit(clock: number, at: number, fade = FADE_IN): number {
  return smooth((clock - at) / fade);
}

export interface Peripherals {
  backlight: MeshStandardMaterial;
  strips: MeshBasicMaterial[];
}

/** Paints the build's RGB for a moment of the boot (`clock`) and of the room (`elapsed`). */
export function createRgb(tower: Tower, peripherals: Peripherals) {
  let settle = 0;
  let elapsed = 0;
  /** Everything was last painted dark, as it is until the first part lights. */
  let dark = false;

  /** The colour for a part `height` up the case: the boot colour, spreading into the wave. */
  function hueAt(height: number): number {
    const wave = (((height * WAVE_SPAN - elapsed * WAVE_SPEED) % 1) + 1) % 1;
    // Turn the short way round the wheel from the boot colour.
    let delta = wave - BOOT_HUE;
    if (delta > 0.5) delta -= 1;
    if (delta < -0.5) delta += 1;
    return (BOOT_HUE + settle * delta + 1) % 1;
  }

  function paint(target: MeshBasicMaterial, height: number, level: number): void {
    target.color.setHSL(hueAt(height), SATURATION, LIGHTNESS).multiplyScalar(level).addScalar(0.02);
  }

  return {
    /**
     * `clock` is seconds since the press (0 while off), `time` the room's
     * running time, `day` how much brighter the diffusers must be drawn so
     * they still read in daylight.
     */
    paint(clock: number, time: number, day: number): void {
      // Until the pump, the first part to light, comes on, every level is 0
      // and the colours come out the same whatever the time: paint them once.
      if (clock <= BOOT.pump) {
        if (dark) return;
        dark = true;
      } else dark = false;
      elapsed = time;
      settle = smooth((clock - BOOT.settleFrom) / (BOOT.settleTo - BOOT.settleFrom));

      tower.fans.forEach((fan, index) => {
        const on = lit(clock, BOOT.fan + index * BOOT.fanStep);
        paint(fan.ring, FAN_HEIGHT[index] ?? 0.5, 3 * on * day);
      });
      tower.ram.forEach((stick, index) => {
        const on = lit(clock, BOOT.ram + index * BOOT.ramStep);
        paint(stick, RAM_HEIGHT + index * 0.02, 2.6 * on * day);
      });
      paint(tower.pump, PUMP_HEIGHT, 2.6 * lit(clock, BOOT.pump) * day);
      paint(tower.gpu, GPU_HEIGHT, 2.6 * lit(clock, BOOT.gpu) * day);

      // The front strips fill from the bottom up.
      const fill = smooth((clock - BOOT.frontFrom) / (BOOT.frontTo - BOOT.frontFrom));
      tower.front.paint(fill, FRONT_GLOW * day, (along, out) =>
        out.setHSL(hueAt(0.05 + along * 0.95), SATURATION, LIGHTNESS),
      );

      // The case lights come on with the parts they sit beside.
      tower.caseLight.color.setHSL(hueAt(CASE_LIGHT_HEIGHT), SATURATION, LIGHTNESS);
      tower.caseLight.intensity = 0.55 * lit(clock, BOOT.pump, 0.4);
      tower.glow.color.setHSL(hueAt(GLOW_HEIGHT), SATURATION, LIGHTNESS);
      tower.glow.intensity = 0.55 * lit(clock, BOOT.gpu, 0.4);

      const desk = lit(clock, BOOT.peripherals, 0.35);
      peripherals.backlight.emissiveIntensity = 1.4 * desk;
      // The mouse's own strip is not behind a diffuser, so it does not brighten by day.
      peripherals.strips.forEach((strip) => paint(strip, 0.1, 2.6 * desk));
    },

    /** How fast the fans turn, 0 to 1, for a moment of the boot. */
    fanSpeed(clock: number): number {
      return smooth((clock - BOOT.fansSpin) / (BOOT.fansFull - BOOT.fansSpin));
    },

    /** The power ring's brightness as a share of steady: two blinks after the press, then steady. */
    ringBlink(clock: number): number {
      if (clock >= BOOT.blinks) return 1;
      const wave = 0.5 + 0.5 * Math.cos((clock / BOOT.blinks) * Math.PI * 4);
      return 0.3 + 1.05 * wave;
    },
  };
}
