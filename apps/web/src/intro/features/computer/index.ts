import { Color, Group, type Object3D, RectAreaLight, Vector3 } from 'three';

import { ease, type Tweens, wait } from '@/intro/shared/anim/tweens';
import { lerp3 } from '@/intro/shared/render/daylight';
import { DESK, TOWER } from '@/intro/shared/layout';

import { buildMonitor } from './monitor';
import { buildPeripherals } from './peripherals';
import { playClick, playPostBeep, startFanNoise } from './sounds';
import { buildTower } from './tower';

/**
 * The power ring is always lit: a soft, steady blue in standby so it is easy
 * to find, a brighter cool white once the machine is on. Levels are what is
 * drawn at night, kept under the bloom threshold so it never haloes.
 */
const RING_STANDBY = new Color('#8fd3ff');
const RING_ON = new Color('#d8f0ff');
const RING_STANDBY_LEVEL = 0.5;
const RING_HOVER_LEVEL = 0.8;
const RING_ON_LEVEL = 0.85;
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
const SPILL_LEVEL = 1.4;
const SPILL = new Color('#d3defc');
/** Share of full RGB brightness shown while the machine is off: none, it is off. */
const STANDBY_RGB = 0;
/** Brightest the front strips are drawn at night, like the fan rings: clear, short of blooming. */
const FRONT_GLOW = 0.6;

/**
 * The gaming PC: tower, monitor, keyboard and mouse. It idles in standby
 * (the power ring glows steadily) until `powerOn`, when the fans spin up, the RGB
 * sweeps on, the POST beep sounds and the monitor wakes to the firmware splash.
 */
export function buildComputer() {
  const group = new Group();
  group.name = 'computer';
  const tower = buildTower();
  tower.group.position.set(TOWER.x, DESK.topY + 0.015, TOWER.z);
  const monitor = buildMonitor();
  const peripherals = buildPeripherals();
  group.add(tower.group, monitor.group, peripherals.group);

  // The lit panel as a light, off until the splash comes up.
  const { width: sw, height: sh } = monitor.screenSize;
  const spill = new RectAreaLight(SPILL, 0, sw, sh);
  spill.position.copy(monitor.screenCenter).addScaledVector(monitor.screenNormal, 0.004);
  spill.lookAt(new Vector3().copy(monitor.screenCenter).add(monitor.screenNormal));
  group.add(spill);

  const towerStrips = [...tower.ram, tower.pump, tower.gpu];
  const strips = [...towerStrips, ...peripherals.strips];
  const color = new Color();
  const state = {
    on: false,
    hovered: false,
    fanSpeed: 0,
    rgb: 0,
    ringBoost: 0,
    ringDay: 1,
    rgbDay: 1,
  };
  let silence: () => void = () => undefined;

  function paintRgb(elapsed: number): void {
    // Off, the fans and strips are dark; they sweep on with the power.
    const level = STANDBY_RGB + (1 - STANDBY_RGB) * state.rgb;
    tower.fans.forEach((fan, index) => {
      // Light the fans one after another as the sweep comes in.
      const sweep = Math.min(Math.max(state.rgb * 1.8 - index * 0.14, 0), 1);
      const local = (STANDBY_RGB + (1 - STANDBY_RGB) * sweep) * state.rgbDay;
      color.setHSL((elapsed * 0.07 + index * 0.07) % 1, 0.95, 0.55).multiplyScalar(3 * local);
      fan.ring.color.copy(color).addScalar(0.02);
    });
    strips.forEach((strip, index) => {
      color
        .setHSL((elapsed * 0.07 + 0.3 + index * 0.05) % 1, 0.9, 0.55)
        // The tower's diffusers brighten by day; the mouse's own strip does not.
        .multiplyScalar(2.6 * level * (index < towerStrips.length ? state.rgbDay : 1));
      strip.color.copy(color).addScalar(0.02);
    });
    // The front strips fill from the bottom as the sweep comes in.
    tower.front.paint(state.rgb, FRONT_GLOW * state.rgbDay, (along, out) =>
      out.setHSL((elapsed * 0.07 + 0.3 - along * 0.4 + 1) % 1, 0.9, 0.55),
    );
    [tower.caseLight, tower.glow].forEach((light, index) => {
      light.color.setHSL((elapsed * 0.07 + index * 0.25) % 1, 0.9, 0.55);
      light.intensity = 0.55 * level;
    });
    peripherals.backlight.emissiveIntensity = 1.4 * state.rgb;
  }

  return {
    group,
    /** Meshes that count as clicking the power button. */
    powerTargets: [tower.hotspot, tower.button] as Object3D[],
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
      tower.glass.daylight(t);
      monitor.screen.envMapIntensity = lerp3(t, 1.4, 1.7, 2.6);
    },

    update(dt: number, elapsed: number): void {
      if (!state.on) {
        // Standby: a steady glow, brighter under the cursor.
        const level = state.hovered ? RING_HOVER_LEVEL : RING_STANDBY_LEVEL;
        tower.buttonRing.color.copy(RING_STANDBY).multiplyScalar(level * state.ringDay);
        paintRgb(elapsed);
        return;
      }
      // A brief brighter pulse as the button is pressed, then steady white.
      const level = RING_ON_LEVEL + state.ringBoost * 0.4;
      tower.buttonRing.color.copy(RING_ON).multiplyScalar(level * state.ringDay);
      tower.fans.forEach((fan, index) => {
        fan.rotor.rotation.z += dt * state.fanSpeed * FAN_SPEED * (0.92 + (index % 3) * 0.05);
      });
      paintRgb(elapsed);
    },

    /** Presses the button and starts the machine. Resolves once the button is back up. */
    async powerOn(tweens: Tweens): Promise<void> {
      if (state.on) return;
      state.on = true;
      playClick();
      silence = startFanNoise(1.6);
      const restZ = tower.button.position.z;

      void tweens.run({
        duration: 1.8,
        delay: 0.2,
        easing: ease.outCubic,
        update: (t) => (state.fanSpeed = t),
      });
      void tweens.run({
        duration: 1.3,
        delay: 0.35,
        easing: ease.inOutSine,
        update: (t) => (state.rgb = t),
      });
      void tweens.run({
        duration: 0.6,
        easing: ease.outCubic,
        update: (t) => (state.ringBoost = 1 - t),
      });
      // The camera ends up nose to the panel; kill its gloss on the way so no
      // highlight survives and the screen is truly black. Clearcoat stays just
      // above zero so the shader does not recompile.
      const { clearcoat, specularIntensity } = monitor.screen;
      const grey = monitor.screen.color.clone();
      void tweens.run({
        duration: 2.4,
        delay: 1,
        easing: ease.inOutSine,
        update: (t) => {
          monitor.screen.clearcoat = Math.max(clearcoat * (1 - t), 0.001);
          monitor.screen.specularIntensity = specularIntensity * (1 - t);
          monitor.screen.color.lerpColors(grey, BLACK, t);
        },
      });
      void wait(tweens, 0.95).then(() => {
        playPostBeep();
        monitor.standby.color.copy(ACTIVE_LED);
        // The panel wakes a beat after the beep, its backlight ramping up.
        void tweens.run({
          duration: 0.5,
          delay: 0.25,
          easing: ease.outCubic,
          update: (t) => {
            monitor.screen.emissive.setScalar(t * SPLASH_LEVEL);
            spill.intensity = t * SPILL_LEVEL;
          },
        });
      });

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
    },

    /** Fades the fan noise out (the page is about to go black). */
    silence(): void {
      silence();
      silence = () => undefined;
    },
  };
}

export type Computer = ReturnType<typeof buildComputer>;
