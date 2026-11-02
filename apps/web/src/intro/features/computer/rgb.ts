import { type MeshBasicMaterial, type MeshStandardMaterial } from 'three';

import type { DeskLights } from './deskLights';
import type { Tower } from './tower';

/**
 * When each part of the build comes on, in seconds after the button is pressed.
 * The press answers at once with the click, the button's travel and the power
 * ring's blinks. The rest is a slow climb from off to on: the fans wake one by
 * one from the bottom of the case as they spin up, the parts inside follow, the
 * front strips rise, the wall starts to glow and everything crests together at
 * `full`. Then the monitor wakes, and the camera stays a moment to take it in.
 */
export const BOOT = {
  /** The power ring blinks twice to show the press took. */
  blinks: 0.5,
  fansSpin: 0.15,
  fansFull: 3.4,
  fan: 0.35,
  fanStep: 0.42,
  fanFade: 1.2,
  /** The glow inside the case, and the light on the glass, under the fans. */
  inside: 0.5,
  insideFade: 2.6,
  pump: 1.3,
  ram: 1.6,
  ramStep: 0.15,
  gpu: 1.9,
  /** How long the pump, RAM and GPU each take to come on. */
  partFade: 1,
  frontFrom: 0.8,
  frontTo: 3.3,
  /** The light on the wall behind the PC. */
  pools: 1.2,
  poolFade: 2.4,
  /** The other strips on the case. */
  trims: 2.2,
  /** The keyboard and mouse. */
  peripherals: 2.5,
  /** How long the strips, keyboard and mouse each take to come on. */
  trimFade: 1.1,
  /** Every part is on and the whole build is at its brightest. */
  full: 3.7,
  /** The POST beep. */
  monitor: 3.9,
  /** The panel's backlight comes up a beat after the beep. */
  panelDelay: 0.25,
  panelFade: 0.7,
  /** The show has made its point and the camera may move on. */
  done: 5,
} as const;

/** How much brighter than steady the build is at the top of its climb, and how long that takes to come and go. */
const CREST = 0.45;
const CREST_RISE = 0.6;
const CREST_FALL = 0.9;
/** Pure colour: lit plastic looks white long before it looks bright if the hue isn't clean. */
const SATURATION = 1;
const LIGHTNESS = 0.5;
/** How far round the colour wheel the wave spans from the bottom of the case to the top: each fan its own colour. */
const WAVE_SPAN = 0.85;
/** Turns per second the wave climbs through the colours. */
const WAVE_SPEED = 0.07;
/** Brightest the strips are drawn at night, like the fan rings: past the bloom's threshold. */
const FRONT_GLOW = 0.85;
/** The strips inside the case stay under the bloom's threshold: they light the parts round them with no neon edge. */
const INSIDE_STRIP = 0.45;
/** How bright the light on the wall is drawn at its middle. */
const WASH_LEVEL = 0.14;
/** Light scattered off a wall has lost most of its purity by the time it reaches the eye. */
const WASH_SATURATION = 0.5;
/** How bright a fan's ring is at its hottest, and the light it throws on the blades. */
const RING_LEVEL = 1.7;
const FAN_GLOW_LEVEL = 0.32;
const BOARD_GLOW_LEVEL = 0.3;
const SHROUD_GLOW_LEVEL = 0.16;
/** How bright the case's own light is: the parts should look lit by the LEDs, not glow themselves. */
const CASE_LIGHT_LEVEL = 0.32;
/** Where each fan sits up the case, 0 at the floor to 1 at the roof, for the wave. */
const FAN_HEIGHT = [0.2, 0.45, 0.7, 0.95, 0.95, 0.75];
const RAM_HEIGHT = 0.72;
const PUMP_HEIGHT = 0.8;
const GPU_HEIGHT = 0.45;
const CASE_LIGHT_HEIGHT = 0.6;
const BOARD_HEIGHT = 0.6;
const SHROUD_HEIGHT = 0.3;
const WASH_HEIGHT = 0.9;

/**
 * The colours the light on the wall keeps to, as hues: cyan round to
 * pink. Yellow and green added to a warm lamp's light go olive on the wall.
 */
const ROOM_HUE_FROM = 0.52;
const ROOM_HUE_SPAN = 0.43;

/** A hue from the whole wheel, folded into the room's range so it never jumps. */
export function roomHue(hue: number): number {
  const fold = hue < 0.5 ? hue * 2 : (1 - hue) * 2;
  return ROOM_HUE_FROM + ROOM_HUE_SPAN * fold;
}

const smooth = (t: number) => {
  const c = Math.min(Math.max(t, 0), 1);
  return c * c * (3 - 2 * c);
};

/** 0 before `at` seconds, easing up to 1 over `fade`. */
export function lit(clock: number, at: number, fade: number): number {
  return smooth((clock - at) / fade);
}

/** The top of the climb, as a share of steady brightness: 1, up to its peak at `BOOT.full`, and back. */
export function crest(clock: number): number {
  const rise = smooth((clock - BOOT.full + CREST_RISE) / CREST_RISE);
  const fall = smooth((clock - BOOT.full) / CREST_FALL);
  return 1 + CREST * rise * (1 - fall);
}

export interface Peripherals {
  backlight: MeshStandardMaterial;
  strips: MeshBasicMaterial[];
}

/** Paints the build's RGB for a moment of the boot (`clock`) and of the room (`elapsed`). */
export function createRgb(tower: Tower, peripherals: Peripherals, room: DeskLights) {
  let elapsed = 0;
  /** How much of its light the PC throws on the room at this hour, 0 to 1. */
  let roomLight = 1;
  /** Everything was last painted dark, as it is until the first part lights. */
  let dark = false;

  /** The colour for a part `height` up the case, in the wave. */
  function hueAt(height: number): number {
    return (((height * WAVE_SPAN - elapsed * WAVE_SPEED) % 1) + 1) % 1;
  }

  function paint(target: MeshBasicMaterial, height: number, level: number): void {
    target.color.setHSL(hueAt(height), SATURATION, LIGHTNESS).multiplyScalar(level).addScalar(0.02);
  }

  /** Unlike the parts, a pool is added to what's behind it: at 0 it must be truly black. */
  function paintPool(target: MeshBasicMaterial, height: number, level: number): void {
    target.color.setHSL(hueAt(height), SATURATION, LIGHTNESS).multiplyScalar(level);
  }

  function paintRoomPool(target: MeshBasicMaterial, height: number, level: number): void {
    target.color.setHSL(roomHue(hueAt(height)), WASH_SATURATION, LIGHTNESS).multiplyScalar(level);
  }

  return {
    setRoomLight(share: number): void {
      roomLight = share;
    },

    /**
     * `clock` is seconds since the press (0 while off), `time` the room's
     * running time, `day` how much brighter the diffusers must be drawn so
     * they still read in daylight.
     */
    paint(clock: number, time: number, day: number): void {
      // Until the press every level is 0 and the colours come out the same
      // whatever the time: paint them once.
      if (clock <= 0) {
        if (dark) return;
        dark = true;
      } else dark = false;
      elapsed = time;
      const peak = crest(clock);

      tower.fans.forEach((fan, index) => {
        const on = lit(clock, BOOT.fan + index * BOOT.fanStep, BOOT.fanFade);
        const height = FAN_HEIGHT[index] ?? 0.5;
        fan.light.paint(
          hueAt(height),
          RING_LEVEL * on * day * peak,
          FAN_GLOW_LEVEL * on * day * peak,
        );
      });
      tower.ram.forEach((stick, index) => {
        const on = lit(clock, BOOT.ram + index * BOOT.ramStep, BOOT.partFade);
        paint(stick, RAM_HEIGHT + index * 0.02, 2.6 * on * day * peak);
      });
      paint(tower.pump, PUMP_HEIGHT, 2.6 * lit(clock, BOOT.pump, BOOT.partFade) * day * peak);
      paint(tower.gpu, GPU_HEIGHT, 2.6 * lit(clock, BOOT.gpu, BOOT.partFade) * day * peak);

      // The front strips fill from the bottom up.
      const fill = smooth((clock - BOOT.frontFrom) / (BOOT.frontTo - BOOT.frontFrom));
      tower.front.paint(fill, FRONT_GLOW * day * peak, (along, out) =>
        out.setHSL(hueAt(0.05 + along * 0.95), SATURATION, LIGHTNESS),
      );

      // The other strips on and in the case.
      const trim = INSIDE_STRIP * lit(clock, BOOT.trims, BOOT.trimFade) * day * peak;
      for (const part of tower.trims) paint(part.material, part.height, trim);
      const inside = lit(clock, BOOT.inside, BOOT.insideFade) * peak;
      const pool = lit(clock, BOOT.pools, BOOT.poolFade) * peak;
      paintPool(tower.interior.board, BOARD_HEIGHT, BOARD_GLOW_LEVEL * inside * day);
      paintPool(tower.interior.shroud, SHROUD_HEIGHT, SHROUD_GLOW_LEVEL * inside * day);
      paintRoomPool(room.wash, WASH_HEIGHT, WASH_LEVEL * pool * roomLight);

      // The case light comes on with the parts it sits beside.
      tower.caseLight.color.setHSL(hueAt(CASE_LIGHT_HEIGHT), SATURATION, LIGHTNESS);
      tower.caseLight.intensity = CASE_LIGHT_LEVEL * inside;

      const desk = lit(clock, BOOT.peripherals, BOOT.trimFade);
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
