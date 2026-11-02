import { type MeshBasicMaterial, type MeshStandardMaterial } from 'three';

import type { DeskLights } from './deskLights';
import type { Tower } from './tower';

/**
 * When each part of the build comes on, in seconds after the button is
 * pressed. The press has to answer at once, so everything is lit within a
 * third of a second: a fast ripple across the build, already in its full range
 * of colours and brighter than it will stay (see `surge`), the front strips
 * shooting up the case as the fans start to turn. The colours climb the case in
 * a slow rainbow wave, the monitor wakes, and the camera stays long enough to
 * see all of it.
 */
export const BOOT = {
  /** The power ring blinks twice to show the press took. */
  blinks: 0.35,
  fansSpin: 0,
  fansFull: 1.1,
  pump: 0,
  ram: 0.02,
  ramStep: 0.025,
  gpu: 0.04,
  fan: 0.02,
  fanStep: 0.03,
  frontFrom: 0,
  frontTo: 0.3,
  peripherals: 0.08,
  /** The POST beep; the panel wakes just after it. */
  monitor: 0.8,
  /** The show has made its point and the camera may move on. */
  done: 2,
} as const;

/** How long a part takes to come on: quick, like a controller switching it on, but not a hard pop. */
const FADE_IN = 0.08;
/** How much brighter than steady everything is at the press, and how long that takes to ease off. */
const SURGE = 0.9;
const SURGE_FADE = 0.7;
/** Pure colour: lit plastic looks white long before it looks bright if the hue isn't clean. */
const SATURATION = 1;
const LIGHTNESS = 0.5;
/** How far round the colour wheel the wave spans from the bottom of the case to the top: each fan its own colour. */
const WAVE_SPAN = 0.85;
/** Turns per second the wave climbs through the colours. */
const WAVE_SPEED = 0.07;
/** Brightest the strips are drawn at night, like the fan rings: past the bloom's threshold. */
const FRONT_GLOW = 1.2;
/** How bright the pools of light on the wall and desk are drawn at their middles. */
const BIAS_LEVEL = 0.2;
const WASH_LEVEL = 0.26;
const DESK_POOL_LEVEL = 0.26;
const UNDER_DESK_LEVEL = 0.22;
/** How bright a fan's ring is painted, and the light it throws, so the PC outshines its wall. */
const RING_LEVEL = 2.2;
const FAN_GLOW_LEVEL = 0.8;
const EDGE_GLOW_LEVEL = 0.3;
const MAT_GLOW_LEVEL = 0.3;
const BOARD_GLOW_LEVEL = 0.5;
const SHROUD_GLOW_LEVEL = 0.4;
/** Where each fan sits up the case, 0 at the floor to 1 at the roof, for the wave. */
const FAN_HEIGHT = [0.2, 0.45, 0.7, 0.95, 0.95, 0.75];
const RAM_HEIGHT = 0.72;
const PUMP_HEIGHT = 0.8;
const GPU_HEIGHT = 0.45;
const CASE_LIGHT_HEIGHT = 0.6;
const MAT_HEIGHT = 0.1;
const BOARD_HEIGHT = 0.6;
const SHROUD_HEIGHT = 0.3;
const BIAS_HEIGHT = 0.5;
const WASH_HEIGHT = 0.9;
const UNDER_DESK_HEIGHT = 0.5;
const DESK_POOL_HEIGHT = 0.2;

/**
 * The colours the pools on the wall and desk keep to, as hues: cyan round to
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
export function lit(clock: number, at: number, fade = FADE_IN): number {
  return smooth((clock - at) / fade);
}

/** The jolt of the press: a share of steady brightness, easing down to 1. */
export function surge(clock: number): number {
  return 1 + SURGE * (1 - smooth(clock / SURGE_FADE));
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
    target.color.setHSL(roomHue(hueAt(height)), SATURATION, LIGHTNESS).multiplyScalar(level);
  }

  return {
    setRoomLight(share: number): void {
      roomLight = share;
    },

    /**
     * `clock` is seconds since the press (0 while off), `time` the room's
     * running time, `day` how much brighter the diffusers must be drawn so
     * they still read in daylight. `stir` is how far the fans and the inside
     * of the case are lit before the press, 0 to 1, as the cursor reaches the PC.
     */
    paint(clock: number, time: number, day: number, stir = 0): void {
      // Until the press every level is 0 and the colours come out the same
      // whatever the time: paint them once.
      if (clock <= 0 && stir <= 0) {
        if (dark) return;
        dark = true;
      } else dark = false;
      elapsed = time;
      const jolt = clock > 0 ? surge(clock) : 1;

      tower.fans.forEach((fan, index) => {
        const on = Math.max(lit(clock, BOOT.fan + index * BOOT.fanStep), stir);
        const height = FAN_HEIGHT[index] ?? 0.5;
        paint(fan.ring, height, RING_LEVEL * on * day * jolt);
        paintPool(fan.glow, height, FAN_GLOW_LEVEL * on * day * jolt);
      });
      tower.ram.forEach((stick, index) => {
        const on = lit(clock, BOOT.ram + index * BOOT.ramStep);
        paint(stick, RAM_HEIGHT + index * 0.02, 2.6 * on * day * jolt);
      });
      paint(tower.pump, PUMP_HEIGHT, 2.6 * lit(clock, BOOT.pump) * day * jolt);
      paint(tower.gpu, GPU_HEIGHT, 2.6 * lit(clock, BOOT.gpu) * day * jolt);

      // The front strips fill from the bottom up.
      const fill = smooth((clock - BOOT.frontFrom) / (BOOT.frontTo - BOOT.frontFrom));
      tower.front.paint(fill, FRONT_GLOW * day * jolt, (along, out) =>
        out.setHSL(hueAt(0.05 + along * 0.95), SATURATION, LIGHTNESS),
      );

      // The other strips on and in the case, and the desk's, shooting out from the tower.
      const trim = FRONT_GLOW * lit(clock, BOOT.peripherals, 0.12) * day * jolt;
      for (const part of tower.trims) paint(part.material, part.height, trim);
      room.edge.paint(fill, FRONT_GLOW * day * jolt, (along, out) =>
        out.setHSL(hueAt(along), SATURATION, LIGHTNESS),
      );
      room.edgeGlow.paint(fill, EDGE_GLOW_LEVEL * roomLight * jolt, (along, out) =>
        out.setHSL(hueAt(along), SATURATION, LIGHTNESS),
      );
      paint(room.mat, MAT_HEIGHT, trim);
      paintPool(
        room.matGlow,
        MAT_HEIGHT,
        MAT_GLOW_LEVEL * lit(clock, BOOT.peripherals, 0.12) * roomLight * jolt,
      );
      const pool = lit(clock, BOOT.peripherals, 0.2) * jolt;
      const inside = Math.max(pool, stir);
      paintPool(tower.interior.board, BOARD_HEIGHT, BOARD_GLOW_LEVEL * inside * day);
      paintPool(tower.interior.shroud, SHROUD_HEIGHT, SHROUD_GLOW_LEVEL * inside * day);
      paintRoomPool(room.bias, BIAS_HEIGHT, BIAS_LEVEL * pool * roomLight);
      paintRoomPool(room.wash, WASH_HEIGHT, WASH_LEVEL * pool * roomLight);
      paintRoomPool(room.under, UNDER_DESK_HEIGHT, UNDER_DESK_LEVEL * pool * roomLight);
      paintRoomPool(room.deskPool, DESK_POOL_HEIGHT, DESK_POOL_LEVEL * pool * roomLight);

      // The case light comes on with the parts it sits beside.
      tower.caseLight.color.setHSL(hueAt(CASE_LIGHT_HEIGHT), SATURATION, LIGHTNESS);
      tower.caseLight.intensity = 0.55 * Math.max(lit(clock, BOOT.pump, 0.15) * jolt, stir);

      const desk = lit(clock, BOOT.peripherals, 0.15);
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
