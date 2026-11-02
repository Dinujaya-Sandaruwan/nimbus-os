import { Color, Group, type Object3D, type Vector3 } from 'three';

import { ease, type Tweens, wait } from '@/intro/shared/anim/tweens';
import { lerp3 } from '@/intro/shared/render/daylight';
import { DESK, TOWER } from '@/intro/shared/layout';

import { buildDeskLights } from './deskLights';
import { buildMonitor } from './monitor';
import { buildPeripherals } from './peripherals';
import { BOOT, createRgb } from './rgb';
import { splashMarkOnPage } from './screenSplash';
import { playClick, playPostBeep, startFanNoise } from './sounds';
import { buildTower } from './tower';

/**
 * The power ring is always lit: a soft, steady blue in standby so it is easy
 * to find, a brighter cool white once the machine is on. Levels are what is
 * drawn at night: under the bloom threshold in standby, over it once on.
 */
const RING_STANDBY = new Color('#8fd3ff');
const RING_ON = new Color('#d8f0ff');
const RING_STANDBY_LEVEL = 0.5;
const RING_HOVER_LEVEL = 0.8;
const RING_ON_LEVEL = 1.6;
const BLACK = new Color('#000000');
const ACTIVE_LED = new Color('#cfe6ff').multiplyScalar(3);
const FAN_SPEED = 26;
/** Brightness of the firmware splash: a lit panel, short of blooming. */
const SPLASH_LEVEL = 0.9;
/**
 * How much light the woken panel throws on the desk and wall in front of
 * it: faint and cool, as a mostly black screen gives, but enough that the
 * room shows the monitor came on.
 */
/** The lit panel's pool of light on the desk under it, at its middle. */
const SPILL_LEVEL = 0.16;
const SPILL = new Color('#d3defc');
/** How much of its light the PC still throws on the wall and desk at those hours. */
const ROOM_LIGHT_EVENING = 0.6;
const ROOM_LIGHT_DAY = 0.16;
/** How much of its full light the case wakes to under the cursor, and how fast, in seconds. */
const HOVER_STIR = 0.22;
const HOVER_EASE = 0.1;
/** How far into the boot the first frame after the press lands, in seconds. */
const PRESS_HEAD_START = 0.06;

/**
 * The gaming PC: tower, monitor, keyboard and mouse. It idles in standby
 * (the power ring glows steadily) until `powerOn`, when the ring blinks, the fans
 * spin up, the RGB comes on part by part in a rainbow wave, the
 * POST beep sounds and the monitor wakes to the firmware splash (see rgb.ts).
 */
export function buildComputer() {
  const group = new Group();
  group.name = 'computer';
  const tower = buildTower();
  tower.group.position.set(TOWER.x, DESK.topY + 0.015, TOWER.z);
  const monitor = buildMonitor();
  const peripherals = buildPeripherals();
  const deskLights = buildDeskLights();
  group.add(tower.group, monitor.group, peripherals.group, deskLights.group);

  const rgb = createRgb(tower, peripherals, deskLights);
  const state = {
    on: false,
    hovered: false,
    /** How far the case has woken under the cursor, 0 to 1. */
    stir: 0,
    /** When the button was pressed, in ms; the boot's clock runs from here. */
    pressedAt: 0,
    ringDay: 1,
    rgbDay: 1,
  };
  let silence: () => void = () => undefined;
  /**
   * Seconds since the press, on the wall clock: a heavy frame must not hold
   * the lights back, the first frame after the press least of all. It starts
   * a little in, so that frame is already lit, not the first step of a fade.
   */
  const bootClock = (): number =>
    state.on ? (performance.now() - state.pressedAt) / 1000 + PRESS_HEAD_START : 0;

  return {
    group,
    /** Meshes that count as clicking the power button. */
    powerTargets: [tower.hotspot, tower.clickArea, tower.button] as Object3D[],
    screen: {
      center: monitor.screenCenter,
      normal: monitor.screenNormal,
      ...monitor.screenSize,
    },
    get isOn(): boolean {
      return state.on;
    },
    powerButtonPosition(target: Vector3): Vector3 {
      return tower.button.getWorldPosition(target);
    },
    /**
     * Where the firmware splash's mark lands on the page, seen head on from
     * `distance` metres with a vertical field of view of `fov` degrees.
     */
    splashMark(distance: number, fov: number, pageHeight: number) {
      const span = 2 * distance * Math.tan((fov * Math.PI) / 360);
      return splashMarkOnPage(pageHeight / span);
    },
    setHovered(value: boolean): void {
      state.hovered = value;
    },

    /**
     * Reflections and lights for the time of day, 0 (night) to 1 (day). The
     * glass side keeps its reflection toward grazing angles at every hour
     * (see towerGlass.ts); the screen shows a faint smear of the bright
     * window by day.
     */
    setDaylight(t: number): void {
      // An unlit ring looks dim against a sunlit room, so it brightens by day,
      // when the bloom threshold is far higher.
      state.ringDay = lerp3(t, 1, 1.4, 2.4);
      // The RGB too, so the lit fans still show against a bright room.
      state.rgbDay = lerp3(t, 1, 1.2, 1.8);
      // The light they throw on the room doesn't: a sunlit wall drowns it.
      rgb.setRoomLight(lerp3(t, 1, ROOM_LIGHT_EVENING, ROOM_LIGHT_DAY));
      tower.glass.daylight(t);
      monitor.screen.envMapIntensity = lerp3(t, 1.4, 1.7, 2.6);
    },

    /** Returns whether it must be drawn again next frame to finish a change. */
    update(dt: number, elapsed: number): boolean {
      const clock = bootClock();
      if (!state.on) {
        // Standby: a steady glow, brighter under the cursor, where the fans
        // and the inside of the case stir too: the PC answers before the click.
        const level = state.hovered ? RING_HOVER_LEVEL : RING_STANDBY_LEVEL;
        tower.buttonRing.color.copy(RING_STANDBY).multiplyScalar(level * state.ringDay);
        const target = state.hovered ? 1 : 0;
        state.stir += (target - state.stir) * (1 - Math.exp(-dt / HOVER_EASE));
        if (Math.abs(target - state.stir) < 0.01) state.stir = target;
        rgb.paint(0, elapsed, state.rgbDay, state.stir * HOVER_STIR);
        return state.stir !== target;
      }
      // Two blinks as the button is pressed, then steady white.
      const level = RING_ON_LEVEL * rgb.ringBlink(clock);
      tower.buttonRing.color.copy(RING_ON).multiplyScalar(level * state.ringDay);
      const speed = rgb.fanSpeed(clock);
      tower.fans.forEach((fan, index) => {
        fan.rotor.rotation.z += dt * speed * FAN_SPEED * (0.92 + (index % 3) * 0.05);
      });
      rgb.paint(clock, elapsed, state.rgbDay);
      return false;
    },

    /**
     * Presses the button and boots the machine. Resolves once the RGB has
     * come on, the monitor has woken and the visitor has seen it, two seconds on.
     */
    async powerOn(tweens: Tweens): Promise<void> {
      if (state.on) return;
      state.on = true;
      state.pressedAt = performance.now();
      playClick();
      silence = startFanNoise(BOOT.fansFull);
      const restZ = tower.button.position.z;

      void (async () => {
        await tweens.run({
          duration: 0.09,
          easing: ease.outCubic,
          update: (t) => (tower.button.position.z = restZ - 0.0022 * t),
        });
        await tweens.run({
          duration: 0.14,
          easing: ease.outCubic,
          update: (t) => (tower.button.position.z = restZ - 0.0022 * (1 - t)),
        });
      })();
      // The camera ends up nose to the panel; kill its gloss on the way so no
      // highlight survives and the screen is truly black. Clearcoat stays just
      // above zero so the shader does not recompile.
      const { clearcoat, specularIntensity } = monitor.screen;
      const grey = monitor.screen.color.clone();
      void tweens.run({
        duration: 1.4,
        delay: BOOT.monitor - 0.4,
        easing: ease.inOutSine,
        update: (t) => {
          monitor.screen.clearcoat = Math.max(clearcoat * (1 - t), 0.001);
          monitor.screen.specularIntensity = specularIntensity * (1 - t);
          monitor.screen.color.lerpColors(grey, BLACK, t);
        },
      });
      void wait(tweens, BOOT.monitor).then(() => {
        playPostBeep();
        monitor.standby.color.copy(ACTIVE_LED);
        // The panel wakes a beat after the beep, its backlight ramping up.
        void tweens.run({
          duration: 0.5,
          delay: 0.25,
          easing: ease.outCubic,
          update: (t) => {
            monitor.screen.emissive.setScalar(t * SPLASH_LEVEL);
            deskLights.spill.color.copy(SPILL).multiplyScalar(t * SPILL_LEVEL);
          },
        });
      });

      await wait(tweens, BOOT.done);
    },

    /** Fades the fan noise out (the page is about to go black). */
    silence(): void {
      silence();
      silence = () => undefined;
    },
  };
}

export type Computer = ReturnType<typeof buildComputer>;
