import { Color, type Light, type LightShadow, Vector3 } from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

import { createCameraRig } from '@/intro/features/camera/rig';
import { buildComputer } from '@/intro/features/computer';
import { createControls } from '@/intro/features/controls';
import { createDaylightCycle, nextTimeOfDay, wallClockTime } from '@/intro/features/daylight';
import { createHint } from '@/intro/features/hint';
import { createLoader, nextPaint, yieldToPage } from '@/intro/features/loader';
import { buildNotice, loadStickerArt } from '@/intro/features/notice';
import { onPhone, type PhoneNotice, showPhoneNotice } from '@/intro/features/phoneNotice';
import { roomSteps } from '@/intro/features/room';
import { createTweens, wait } from '@/intro/shared/anim/tweens';
import { config } from '@/intro/shared/config';
import { loadFonts } from '@/intro/shared/fonts';
import { CORKBOARD, ROOM } from '@/intro/shared/layout';
import { lerp3 } from '@/intro/shared/render/daylight';
import { bakeEnvironment } from '@/intro/shared/render/environment';
import { startFrameGovernor } from '@/intro/shared/render/governor';
import { createLightSets } from '@/intro/shared/render/lightSets';
import { dedupeMaterials } from '@/intro/shared/render/materialDedupe';
import { chooseMirrored } from '@/intro/shared/render/mirrorLayer';
import { freezeStatic } from '@/intro/shared/render/meshes';
import { batchStatic, buildNormalStandIns } from '@/intro/shared/render/staticBatch';
import { createStage, NORMALS_LAYER } from '@/intro/shared/render/stage';
import { createPicker } from '@/intro/shared/interaction/picker';
import { uploadTextures } from '@/intro/shared/render/textureUpload';
import { limitTextureSize } from '@/intro/shared/render/textureLimit';

import { dropCurtain } from './curtain';
import { planLights } from './lightPlan';
import { SKIP_REASONS, skipToDesktop } from './skip';
import { watchFrames } from './watchdog';

type State = 'room' | 'reading' | 'moving' | 'booting';

/** The shortest second hand, in CSS pixels, whose tick is worth a frame. */
const SECOND_HAND_PIXELS = 4;
/** How long after a frame the room counts as resting, for background shader compiles, in ms. */
const QUIET_MS = 300;

/** How long the room may take to load before the desktop goes on without it, in ms. */
const LOAD_PATIENCE_MS = 90_000;

/**
 * How long the lights have the machine to themselves after the press, in ms.
 * Starting Linux and loading the desktop are heavy on the main thread, and
 * nothing may get between the click and the first lit frames.
 */
const LIGHTS_FIRST_MS = 350;
/** The sharpest the PC comes on if it is pressed before the governor has timed the room's frames. */
const BOOT_PIXEL_RATIO = 1.25;
/** How long the camera takes from the lit PC to the monitor, in seconds. */
const MONITOR_FLIGHT_S = 1.8;

/** How the room hands the screen over to the desktop. */
export interface IntroHandlers {
  /** The power button was pressed: start the machine during the fly-in. */
  onPower(): void;
  /**
   * Put the desktop on the page. `carried` says the room's curtain is showing
   * the boot screen's mark and bar, so the desktop's own should carry on from them.
   */
  onHandoff(carried: boolean): Promise<void>;
}

/**
 * Builds the room, then runs the intro: the chalk note on the wall points at the PC,
 * the notice can be read up close or followed out to the portfolio, and the
 * power button flies the camera into the black monitor and hands over to
 * the desktop, removing the room once the screen is black.
 */
export async function startIntro(container: HTMLElement, handlers: IntroHandlers): Promise<void> {
  /** Start-up costs, in ms, read by the bench in development. */
  const timings = {
    compileMs: 0,
    /** Sending the textures to the GPU ahead of the first frame. */
    uploadMs: 0,
    firstFrameAt: 0,
    firstFrameMs: 0,
    /** The build steps under each loader label, added up. */
    steps: {} as Record<string, number>,
    /** Every build step on its own, in the order they ran: [label, ms]. */
    runs: [] as [string, number][],
    /** Main-thread tasks over 50 ms since navigation: [start, duration]. */
    longTasks: [] as [number, number][],
  };
  if (import.meta.env.DEV && PerformanceObserver.supportedEntryTypes.includes('longtask')) {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        timings.longTasks.push([Math.round(entry.startTime), Math.round(entry.duration)]);
      }
    }).observe({ type: 'longtask', buffered: true });
  }
  /** Runs one build step, timing it in development. */
  const timed = <T>(label: string, run: () => T): T => {
    if (!import.meta.env.DEV) return run();
    const from = performance.now();
    try {
      return run();
    } finally {
      const ms = performance.now() - from;
      timings.steps[label] = Math.round((timings.steps[label] ?? 0) + ms);
      timings.runs.push([label, Math.round(ms)]);
    }
  };
  /** Up over the room on a phone, until the visitor carries on. */
  let phoneNotice: PhoneNotice | null = null;
  const loader = createLoader(document.body);
  loader.progress('Starting Pepol OS', 0.02);
  await Promise.all([loadFonts(), loadStickerArt()]);

  // `?webgl=fail` tries a GPU context that cannot be made, in development.
  if (import.meta.env.DEV && new URLSearchParams(window.location.search).get('webgl') === 'fail') {
    throw new Error('Simulated: the WebGL context could not be created');
  }
  const stage = createStage(container);
  /** Set once the room is being taken down, when losing the GPU context is expected. */
  let leaving = false;
  /** Read through a call: TypeScript would take it as unchanged since it was set. */
  const isLeaving = (): boolean => leaving;
  /** What losing the GPU context does once the room is up; until then, loading fails. */
  let onContextLost: (() => void) | null = null;
  const contextLost = new Promise<never>((_resolve, reject) => {
    stage.canvas.addEventListener('webglcontextlost', () => {
      if (leaving) return;
      // Nothing more can be drawn, and the room does not wait for the context to come back.
      stage.stop();
      if (onContextLost) onContextLost();
      else reject(new Error('The WebGL context was lost while the room loaded'));
    });
  });
  // Raced against loading below, and not awaited once the room is up.
  contextLost.catch(() => undefined);
  // A driver that never finishes compiling shouldn't hold the visitor up for good.
  let loadTimer = 0;
  const outOfPatience = new Promise<never>((_resolve, reject) => {
    loadTimer = window.setTimeout(() => {
      leaving = true;
      stage.stop();
      reject(new Error('The room took too long to load'));
    }, LOAD_PATIENCE_MS);
  });
  outOfPatience.catch(() => undefined);
  const { scene, camera, renderer, quality } = stage;
  RectAreaLightUniformsLib.init();
  scene.background = new Color('#020203');

  const room = roomSteps(quality);
  const total = room.steps.length + 3;
  for (const [index, [label, run]] of room.steps.entries()) {
    loader.progress('Preparing the room', (index + 0.5) / total);
    await nextPaint();
    timed(label, run);
  }
  loader.progress('Preparing the room', (room.steps.length + 0.5) / total);
  await nextPaint();
  const notice = timed('notice', buildNotice);
  loader.progress('Preparing the computer', (room.steps.length + 1.5) / total);
  await nextPaint();
  const computer = timed('computer', buildComputer);
  // The camera frames the room before the note is chalked, so its arrow can aim
  // at the power button as seen from where the camera rests.
  const rig = createCameraRig(camera, stage.canvas, { onFirstLook: () => controls.hideTip() });
  stage.onResize((width, height) => rig.resize(width, height));
  const hint = createHint(computer.powerButtonPosition(new Vector3()), rig.homePose().position);
  scene.add(room.group, notice.group, computer.group, hint.group);

  loader.progress('Preparing the graphics', (room.steps.length + 2.5) / total);
  await nextPaint();
  const fairyLights = {
    color: '#ffb566',
    intensity: 1.6,
    position: [CORKBOARD.x, CORKBOARD.y + CORKBOARD.height / 2, ROOM.backZ] as [
      number,
      number,
      number,
    ],
    size: [CORKBOARD.width, 0.08] as [number, number],
  };
  const reflections = timed('reflections', () => ({
    night: bakeEnvironment(renderer, [...room.envPanels.night, fairyLights]),
    day: bakeEnvironment(renderer, room.envPanels.day, '#3b3936'),
  }));
  // Only the sun moves with the time of day. The other shadow maps are drawn
  // when their light comes on and once a fade settles, not on its every frame.
  type Shadowed = Light & { shadow?: LightShadow };
  const fixedShadows: Shadowed[] = [];
  scene.traverse((object) => {
    const light = object as Shadowed;
    if (!light.isLight || !light.castShadow || light.userData.dynamic === true || !light.shadow)
      return;
    light.shadow.autoUpdate = false;
    fixedShadows.push(light);
  });
  /** Redraws the sun's shadow map on the next frame, and those of `lights`. */
  const refreshShadows = (lights: readonly Shadowed[] = fixedShadows): void => {
    for (const light of lights) if (light.shadow) light.shadow.needsUpdate = true;
    stage.refreshShadows();
  };
  /** Set while the daylight fades, when only the sun's shadows need redrawing. */
  let fading = false;
  /** Read through a call: TypeScript would take it as unchanged since the last read. */
  const isMoving = (): boolean => daylight.moving;
  // Everything the time of day touches. The lamps are still on in the
  // evening, so it keeps the night reflections; the swap to day's happens
  // mid-fade, when the blend hides it.
  const applyDaylight = (t: number): void => {
    room.setDaylight(t);
    notice.setDaylight(t);
    computer.setDaylight(t);
    scene.environment = t < 0.75 ? reflections.night : reflections.day;
    scene.environmentIntensity = lerp3(t, 0.9, 0.95, 1);
    renderer.toneMappingExposure = lerp3(t, 1.3, 1.15, 0.95);
    // Sunlit white paper would otherwise glow; only real lights should.
    if (stage.bloom) stage.bloom.threshold = lerp3(t, 0.9, 1.1, 2.2);
    // The sun moves with the time of day, and the shadow maps are static otherwise.
    refreshShadows(fading ? [] : fixedShadows);
  };
  const daylight = createDaylightCycle(applyDaylight);
  await yieldToPage();
  // Parts built alike share one material. Any the daylight changes keep
  // their own: the sweep shows which, and the room is put back after it.
  const materials = timed('materials', () =>
    dedupeMaterials(scene, (step) => {
      for (const level of [0, 0.25, 0.5, 0.75, 1]) {
        applyDaylight(level);
        step();
      }
      applyDaylight(daylight.level);
    }),
  );
  await yieldToPage();
  // Static parts that share a material are drawn as one mesh per part of
  // the room. The pointer's targets stay as they are to be picked.
  const pickable = [...computer.powerTargets, ...notice.linkTargets, ...notice.paperTargets];
  const batches = timed('batches', () => batchStatic(scene, { keep: pickable }));
  // The ambient occlusion only needs triangles, so it draws each part of the
  // room as one stand-in, materials and all. Nothing is added to the scene
  // after this.
  const standIns =
    stage.passMaterials.length > 0
      ? buildNormalStandIns(scene, NORMALS_LAYER, { keep: pickable })
      : null;
  if (standIns) stage.useNormalsLayer();
  await yieldToPage();
  // The window's mirror draws only what would show in it.
  const mirrored = chooseMirrored(scene);
  freezeStatic(scene);
  let lastFrameAt = 0;
  // Lights that are dark are hidden, so fragments don't pay for them. The
  // composer's target stands for every target the room is drawn into, so
  // the programs compiled are the variants drawing uses.
  const lightSets = createLightSets(renderer, scene, camera, {
    target: stage.composer.renderTarget1,
    onShow: (entered) => refreshShadows(entered),
    busy: () => performance.now() - lastFrameAt < QUIET_MS,
    passMaterials: stage.passMaterials,
  });
  const lights = planLights({
    sets: lightSets,
    daylight,
    applyDaylight,
    wake: () => stage.invalidate(),
  });

  // A tier short of memory sends the big canvases at a smaller size.
  limitTextureSize(scene, stage.quality.maxTextureSize);
  rig.update(0);
  const compileFrom = performance.now();
  // Only the lights for now: the other sets compile once the room is up.
  // The driver links them, and the post-processing passes, while the
  // textures go up a slice at a time, so the first frame pays for none.
  const compiled = Promise.all([lightSets.warmUp(lights.wanted()), stage.prepare()]).then(() => {
    timings.compileMs = performance.now() - compileFrom;
  });
  await Promise.race([
    uploadTextures(renderer, scene, { rest: yieldToPage }),
    contextLost,
    outOfPatience,
  ]);
  timings.uploadMs = performance.now() - compileFrom;
  await Promise.race([compiled, contextLost, outOfPatience]);
  window.clearTimeout(loadTimer);
  refreshShadows();

  // The room is drawn only when something changes; everything that can
  // change it wakes the loop here.
  const wake = (): void => stage.invalidate();
  // Input means the camera or a highlight is about to move.
  const stir = (): void => stage.invalidate(true);
  const tweens = createTweens({ onStart: wake });
  const picker = createPicker(stage.canvas, camera, { onChange: wake });
  const inputs = ['pointermove', 'pointerdown', 'pointerup', 'pointercancel', 'wheel', 'keydown'];
  for (const type of inputs) window.addEventListener(type, stir, { passive: true });
  stage.canvas.addEventListener('pointerleave', stir);
  // The wall clock ticks each second, but a resting room is only drawn for
  // it when the tick can be seen: a full frame costs over 100 ms of GPU.
  // Out of view, nothing is drawn; too small to make out the second hand,
  // the room is drawn once a minute so the minute hand keeps up.
  let tick = 0;
  let drawnMinute = -1;
  const everySecond = (): void => {
    // Follow the visitor's clock into the evening even while nothing draws.
    if (!daylight.moving) daylight.update(0);
    const hand = room.secondHandPixels(camera, stage.canvas.clientHeight);
    const minute = wallClockTime(daylight.timeOfDay, new Date()).getMinutes();
    if (daylight.moving || hand >= SECOND_HAND_PIXELS || (hand > 0 && minute !== drawnMinute)) {
      stage.invalidate();
    }
    tick = window.setTimeout(everySecond, 1000 - (Date.now() % 1000) + 5);
  };
  let state: State = 'room';

  async function read(): Promise<void> {
    if (state !== 'room') return;
    state = 'moving';
    picker.clear();
    // Landscape screens frame the whole board centred; portrait ones go in close on the note.
    const landscape = stage.canvas.clientWidth >= stage.canvas.clientHeight;
    const pose = landscape ? rig.fitPose(notice.boardFocus, 1.08) : rig.fitPose(notice.focus, 1.14);
    await rig.flyTo(tweens, pose, { duration: 1.6, arc: 0.04 });
    state = 'reading';
    controls.setBackVisible(true);
  }

  async function back(): Promise<void> {
    if (state !== 'reading') return;
    state = 'moving';
    controls.setBackVisible(false);
    await rig.flyTo(tweens, rig.homePose(), { duration: 1.4, arc: 0.04, returnToRoom: true });
    state = 'room';
  }

  /** Nothing of the room is needed any more: frees the GPU and the page. */
  function removeRoom(): void {
    leaving = true;
    stopGovernor();
    lightSets.dispose();
    window.clearTimeout(tick);
    for (const type of inputs) window.removeEventListener(type, stir);
    picker.dispose();
    controls.dispose();
    rig.dispose();
    hint.dispose();
    phoneNotice?.dispose();
    stage.dispose();
    container.remove();
    document.body.classList.remove('in-room');
    if (import.meta.env.DEV) delete (window as { __intro?: unknown }).__intro;
  }

  /** Leaves the room for the desktop at once, with a notice saying why. */
  function abandon(reason: string): void {
    if (state === 'booting') return;
    state = 'booting';
    removeRoom();
    void skipToDesktop(container, handlers, reason);
  }

  async function powerOn(): Promise<void> {
    if (state === 'booting' || state === 'moving') return;
    state = 'booting';
    picker.clear();
    controls.retire();
    window.setTimeout(() => handlers.onPower(), LIGHTS_FIRST_MS);

    // Frames at a ratio nobody has timed yet could be far too slow for the
    // fans to turn: on a retina screen the room's full ratio is 5 fps on an M2.
    if (!framesTimed) stage.setMotionPixelRatio(Math.min(stage.motionPixelRatio, BOOT_PIXEL_RATIO));
    // Draw straight away rather than wait for the next thing to wake the loop.
    const booted = computer.powerOn(tweens);
    stage.invalidate(true);
    await booted;
    await wait(tweens, 0.05);
    const atMonitor = rig.fillPose(computer.screen, 0.9);
    const flight = rig.flyTo(tweens, atMonitor, {
      duration: MONITOR_FLIGHT_S,
      arc: 0.08,
    });

    // The boot screen fades in over the very end of the flight, so the camera
    // never sits waiting at the panel and the mark and bar never leave the screen.
    await wait(tweens, MONITOR_FLIGHT_S - config.curtainDownMs / 1000);
    const curtain = dropCurtain(
      computer.splashMark(
        atMonitor.position.distanceTo(atMonitor.target),
        atMonitor.fov,
        window.innerHeight,
      ),
    );
    computer.silence();
    await Promise.all([flight, curtain.settled]);

    removeRoom();
    // Whatever comes of the handoff, the curtain must not stay down: it holds no
    // way out if the desktop never comes.
    try {
      await handlers.onHandoff(true);
    } finally {
      await curtain.lift();
    }
  }

  const controls = createControls(document.body, {
    developerUrl: config.developerUrl,
    onPower: () => void powerOn(),
    onBack: () => void back(),
    daylight: {
      upcoming: () => nextTimeOfDay(daylight.timeOfDay),
      next: () => {
        const settled = daylight.next();
        stage.invalidate();
        return settled;
      },
      onChange: (listener) => daylight.onChange(listener),
    },
  });

  picker.add({
    targets: computer.powerTargets,
    cursor: 'pointer',
    enabled: () => state === 'room',
    onEnter: () => hint.setEmphasis(true),
    onLeave: () => hint.setEmphasis(false),
    onClick: () => void powerOn(),
  });
  picker.add({
    targets: notice.linkTargets,
    cursor: 'pointer',
    enabled: () => state === 'room' || state === 'reading',
    onEnter: () => notice.setLinkHovered(true),
    onLeave: () => notice.setLinkHovered(false),
    onClick: () => window.open(config.developerUrl, '_blank', 'noopener'),
  });
  picker.add({
    targets: notice.paperTargets,
    cursor: 'zoom-in',
    enabled: () => state === 'room',
    onClick: () => void read(),
  });

  // How long the curtains have swayed and the clouds drifted. It only runs
  // between frames drawn back to back, so while the room rests they hold
  // still and pick up where they stopped, rather than jump on each clock tick.
  let swaySeconds = 0;
  /** A move of the daylight is waiting for its lights to compile. */
  let held = false;
  stage.onFrame((dt, elapsed, info) => {
    lastFrameAt = performance.now();
    if (info.continuous) swaySeconds += dt;
    tweens.tick(dt);
    fading = daylight.moving;
    const canMove = lights.canMove();
    held = daylight.moving && !canMove;
    daylight.update(canMove ? dt : 0);
    // Settled: the fixed shadows catch up with anything that moved meanwhile.
    const settled = fading && !isMoving();
    fading = false;
    if (settled) refreshShadows();
    lights.update();
    const shown = wallClockTime(daylight.timeOfDay, new Date());
    room.update(shown, swaySeconds);
    drawnMinute = shown.getMinutes();
    computer.update(dt, elapsed);
    const looking = rig.update(dt);
    picker.update();
    // The chalk note shows only while the room waits for the power button,
    // however the machine was switched on.
    const writing = hint.update(dt, state === 'room' && !computer.isOn);
    // Draw again next frame while anything is on the move; the fans spin
    // for as long as the machine is on. A move held for its lights draws
    // nothing new, so it leaves the GPU to compile them until it is woken.
    return tweens.busy || (daylight.moving && canMove) || computer.isOn || looking || writing;
  });

  const benching = import.meta.env.DEV && new URLSearchParams(window.location.search).has('bench');

  if (import.meta.env.DEV) {
    Object.assign(window, {
      __intro: {
        stage,
        rig,
        tweens,
        computer,
        notice,
        room,
        daylight,
        timings,
        lightSets,
        lights,
        materials,
        batches,
        standIns,
        mirrored,
        /** Fakes a slow GPU for the watchdog: each frame holds the main thread for `ms`. */
        slowFrames(ms: number): () => void {
          return stage.onFrame(() => {
            const end = performance.now() + ms;
            while (performance.now() < end) {
              // Busy, like a GPU behind on its work.
            }
            return undefined;
          });
        },
      },
    });
    // The first frame, from navigation, and how long it took with the GPU waited for.
    const once = stage.onFrame(() => {
      once();
      const from = performance.now();
      timings.firstFrameAt = from;
      setTimeout(() => {
        const gl = renderer.getContext();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        timings.firstFrameMs = performance.now() - from;
      });
      return undefined;
    });
    if (benching) {
      // Pinned for the bench so every screenshot matches: 10:10:30 on the clock.
      const benchClock = new Date(2026, 0, 1, 10, 10, 30);
      // The curtains and clouds as they were when the bench pinned performance.now.
      const benchSway = 123.456;
      // Where the room opens, before the visitor has turned the camera.
      const benchHome = rig.homePose();
      void import('./bench').then(({ installBench }) =>
        installBench({
          stage,
          homePose: () => benchHome,
          noticePose: () => rig.fitPose(notice.boardFocus, 1.08),
          async freeze(level) {
            applyDaylight(level);
            await lights.rest(level);
            room.update(benchClock, benchSway);
            computer.update(0, 0);
            hint.setEmphasis(false);
            hint.draw();
            hint.update(10, true);
          },
          thaw() {
            applyDaylight(daylight.level);
            lights.update();
          },
        }),
      );
    }
  }

  onContextLost = () => abandon(SKIP_REASONS.lost);
  stage.start();
  everySecond();
  // The bench measures each tier as it is, so under it the tier never steps down.
  // The governor sends frames through the motion chain as soon as it lowers the
  // ratio, and those would stall on the samples warmMotion is still readying.
  let warming = !benching;
  /** The governor has settled on a ratio moving frames can be drawn at. */
  let framesTimed = false;
  const stopGovernor = benching
    ? startFrameGovernor(stage, { paused: () => held })
    : watchFrames(stage, {
        paused: () => held || warming,
        resting: () =>
          (state === 'room' || state === 'reading') &&
          !daylight.moving &&
          performance.now() - lastFrameAt > QUIET_MS,
        onSettled: () => (framesTimed = true),
        onHopeless: () => abandon(SKIP_REASONS.slow),
      });
  // Once the first frame is up: moving frames' samples, then everything else the
  // visitor can reach, compiled a little at a time.
  const afterFirst = stage.onFrame(() => {
    afterFirst();
    setTimeout(() => {
      void stage
        .warmMotion({
          busy: () => performance.now() - lastFrameAt < QUIET_MS,
          stopped: isLeaving,
        })
        .catch(console.error)
        .then(() => {
          warming = false;
          if (isLeaving()) return;
          lights.prepareAhead(stage.quality.lightSetsAhead);
          stage.invalidate();
        });
    }, 0);
    return undefined;
  });
  await loader.done();
  if (isLeaving()) return;
  if (onPhone()) phoneNotice = showPhoneNotice();
  await sleep(600);
  if (isLeaving()) return;
  hint.draw();
  stage.invalidate();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
