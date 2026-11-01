import { Color, Vector3 } from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

import { createCameraRig } from '@/intro/features/camera/rig';
import { buildComputer } from '@/intro/features/computer';
import { createControls } from '@/intro/features/controls';
import { createDaylightCycle, nextTimeOfDay, wallClockTime } from '@/intro/features/daylight';
import { createHint } from '@/intro/features/hint';
import { createLoader, nextPaint } from '@/intro/features/loader';
import { buildNotice } from '@/intro/features/notice';
import { roomSteps } from '@/intro/features/room';
import { createTweens, wait } from '@/intro/shared/anim/tweens';
import { config } from '@/intro/shared/config';
import { loadFonts } from '@/intro/shared/fonts';
import { CORKBOARD, ROOM } from '@/intro/shared/layout';
import { lerp3 } from '@/intro/shared/render/daylight';
import { bakeEnvironment } from '@/intro/shared/render/environment';
import { startFrameGovernor } from '@/intro/shared/render/governor';
import { freezeStatic } from '@/intro/shared/render/meshes';
import { createStage } from '@/intro/shared/render/stage';
import { createPicker } from '@/intro/shared/interaction/picker';

type State = 'room' | 'reading' | 'moving' | 'booting';

/** How the room hands the screen over to the desktop. */
export interface IntroHandlers {
  /** The power button was pressed: start the machine during the fly-in. */
  onPower(): void;
  /** The monitor fills the black screen: put the desktop underneath it. */
  onHandoff(): Promise<void>;
}

/**
 * Builds the room, then runs the intro: the pencil hint points at the PC,
 * the notice can be read up close or followed out to the portfolio, and the
 * power button flies the camera into the black monitor and hands over to
 * the desktop, removing the room once the screen is black.
 */
export async function startIntro(container: HTMLElement, handlers: IntroHandlers): Promise<void> {
  const loader = createLoader(document.body);
  loader.progress('Finding the light switch', 0.02);
  await loadFonts();

  const stage = createStage(container);
  const { scene, camera, renderer, quality } = stage;
  RectAreaLightUniformsLib.init();
  scene.background = new Color('#020203');

  const room = roomSteps(quality);
  const total = room.steps.length + 3;
  for (const [index, [label, run]] of room.steps.entries()) {
    loader.progress(label, (index + 0.5) / total);
    await nextPaint();
    run();
  }
  loader.progress('Pinning up the notice', (room.steps.length + 0.5) / total);
  await nextPaint();
  const notice = buildNotice();
  loader.progress('Plugging in the PC', (room.steps.length + 1.5) / total);
  await nextPaint();
  const computer = buildComputer();
  scene.add(room.group, notice.group, computer.group);

  loader.progress('Warming up the GPU', (room.steps.length + 2.5) / total);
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
  const reflections = {
    night: bakeEnvironment(renderer, [...room.envPanels.night, fairyLights]),
    day: bakeEnvironment(renderer, room.envPanels.day, '#3b3936'),
  };
  // Everything the time of day touches. The lamps are still on in the
  // evening, so it keeps the night reflections; the swap to day's happens
  // mid-fade, when the blend hides it.
  const daylight = createDaylightCycle((t) => {
    room.setDaylight(t);
    notice.setDaylight(t);
    computer.setDaylight(t);
    scene.environment = t < 0.75 ? reflections.night : reflections.day;
    scene.environmentIntensity = lerp3(t, 0.9, 0.95, 1);
    renderer.toneMappingExposure = lerp3(t, 1.3, 1.15, 0.95);
    // Sunlit white paper would otherwise glow; only real lights should.
    if (stage.bloom) stage.bloom.threshold = lerp3(t, 0.9, 1.1, 2.2);
    // The sun moves with the time of day, and the shadow maps are static otherwise.
    stage.refreshShadows();
  });
  freezeStatic(scene);

  const rig = createCameraRig(camera, stage.canvas, { onFirstLook: () => controls.hideTip() });
  stage.onResize((width, height) => rig.resize(width, height));
  rig.update(0);
  await renderer.compileAsync(scene, camera);
  stage.refreshShadows();

  const tweens = createTweens();
  const hint = createHint(document.body);
  const picker = createPicker(stage.canvas, camera);
  let state: State = 'room';

  async function read(): Promise<void> {
    if (state !== 'room') return;
    state = 'moving';
    picker.clear();
    hint.setVisible(false);
    await rig.flyTo(tweens, rig.fitPose(notice.focus, 1.14), { duration: 1.6, arc: 0.04 });
    state = 'reading';
    controls.setBackVisible(true);
  }

  async function back(): Promise<void> {
    if (state !== 'reading') return;
    state = 'moving';
    controls.setBackVisible(false);
    await rig.flyTo(tweens, rig.homePose(), { duration: 1.4, arc: 0.04, returnToRoom: true });
    state = 'room';
    hint.setVisible(true);
  }

  async function powerOn(): Promise<void> {
    if (state === 'booting' || state === 'moving') return;
    state = 'booting';
    picker.clear();
    computer.setHovered(false);
    hint.setVisible(false);
    controls.retire();
    handlers.onPower();

    await computer.powerOn(tweens);
    await wait(tweens, 0.5);
    await rig.flyTo(tweens, rig.fillPose(computer.screen, 0.9), { duration: 3, arc: 0.08 });

    // The splash fills the view, then the page fades to black like the panel
    // dropping its picture as the OS takes over.
    const curtain = document.createElement('div');
    curtain.className = 'intro-curtain';
    document.body.append(curtain);
    curtain.getBoundingClientRect();
    curtain.classList.add('is-down');
    computer.silence();
    await sleep(800);

    // Nothing of the room is needed any more: free the GPU and the page.
    stopGovernor();
    picker.dispose();
    controls.dispose();
    rig.dispose();
    hint.dispose();
    stage.dispose();
    container.remove();
    document.body.classList.remove('in-room');
    if (import.meta.env.DEV) delete (window as { __intro?: unknown }).__intro;

    await handlers.onHandoff();
    curtain.classList.add('is-lifting');
    curtain.classList.remove('is-down');
    await sleep(config.curtainFadeMs);
    curtain.remove();
  }

  const controls = createControls(document.body, {
    developerUrl: config.developerUrl,
    onPower: () => void powerOn(),
    onBack: () => void back(),
    daylight: {
      upcoming: () => nextTimeOfDay(daylight.timeOfDay),
      next: () => daylight.next(),
      onChange: (listener) => daylight.onChange(listener),
    },
  });

  picker.add({
    targets: computer.powerTargets,
    cursor: 'pointer',
    enabled: () => state === 'room',
    onEnter: () => {
      computer.setHovered(true);
      hint.setEmphasis(true);
    },
    onLeave: () => {
      computer.setHovered(false);
      hint.setEmphasis(false);
    },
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

  const button = new Vector3();
  const edge = new Vector3();
  const right = new Vector3();
  stage.onFrame((dt, elapsed) => {
    tweens.tick(dt);
    daylight.update(dt);
    room.update(wallClockTime(daylight.timeOfDay, new Date()));
    computer.update(dt, elapsed);
    rig.update(dt);
    picker.update();

    // Keep the pencil note pinned to the power button.
    computer.powerButtonPosition(button);
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    edge.copy(button).addScaledVector(right, 0.0115).project(camera);
    button.project(camera);
    if (button.z > 1 || Math.abs(button.x) > 1.05 || Math.abs(button.y) > 1.05) {
      hint.update(null, 0);
    } else {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const x = (button.x * 0.5 + 0.5) * width;
      const y = (-button.y * 0.5 + 0.5) * height;
      const radius = Math.abs((edge.x * 0.5 + 0.5) * width - x);
      hint.update({ x, y }, radius);
    }
  });

  stage.canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    stage.stop();
  });

  if (import.meta.env.DEV) {
    Object.assign(window, { __intro: { stage, rig, tweens, computer, notice, room, daylight } });
  }

  stage.start();
  const stopGovernor = startFrameGovernor(stage);
  await loader.done();
  await sleep(600);
  hint.draw();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
