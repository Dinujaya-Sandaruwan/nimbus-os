/**
 * Starts and resizes X in the guest through nimbus-display
 * (tools/image/overlay/usr/local/sbin/nimbus-display), and shares its
 * clipboard.
 */
import { machine } from '@/system/vm/machine';

const COMMAND = '/usr/local/sbin/nimbus-display';
/** Systems from before Linux apps start JWM, or no X at all, instead. */
const WINDOW_MANAGER = '/usr/local/bin/nimbus-wm';

/** The largest screen the emulator draws. */
export const MAX_SIZE = { width: 2560, height: 1600 };
/** Smallest screen bochs-drm offers. */
export const MIN_SIZE = { width: 320, height: 200 };

export interface ScreenSize {
  width: number;
  height: number;
}

export type StartResult =
  | { ok: true }
  /** The machine predates Linux apps (older kernel and system). */
  | { ok: false; unsupported: true; message: string }
  | { ok: false; unsupported: false; message: string };

/**
 * The guest screen size for a page of the given size (CSS pixels, not
 * device pixels: every pixel costs emulator time). The screen covers the
 * whole page when it can. bochs-drm only offers modes that fit twice into
 * video memory, so machines with less of it get a smaller screen.
 */
export function screenSizeFor(width: number, height: number, videoMemory = 0): ScreenSize {
  const clamp = (value: number, min: number, max: number) =>
    Math.min(max, Math.max(min, Math.ceil(value)));
  let w = clamp(width, MIN_SIZE.width, MAX_SIZE.width);
  let h = clamp(height, MIN_SIZE.height, MAX_SIZE.height);
  const pixels = videoMemory / 8;
  if (pixels && w * h > pixels) {
    const scale = Math.sqrt(pixels / (w * h));
    w = Math.max(MIN_SIZE.width, Math.floor(w * scale));
    h = Math.max(MIN_SIZE.height, Math.floor(h * scale));
  }
  // Mode widths are kept to multiples of 8, as video modes usually are.
  const fits = (value: number) => pixels === 0 || value * h <= pixels;
  const rounded = Math.ceil(w / 8) * 8;
  return {
    width: rounded <= MAX_SIZE.width && fits(rounded) ? rounded : w & ~7,
    height: h & ~1,
  };
}

function quote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/** Starts X and the window manager for the user, if they are not running. */
export async function startX(user: string, size: ScreenSize): Promise<StartResult> {
  const { code, stderr } = await machine.agent.exec(
    `[ -x ${WINDOW_MANAGER} ] || exit 127; ` +
      `${COMMAND} start ${quote(user)} ${size.width} ${size.height}`,
  );
  if (code === 0) return { ok: true };
  if (code === 127 || stderr.includes('no graphics support')) {
    return {
      ok: false,
      unsupported: true,
      message:
        'This machine was created with an older system that cannot run Linux apps in windows. ' +
        'Resetting Nimbus in Settings installs the newer system.',
    };
  }
  return {
    ok: false,
    unsupported: false,
    message: stderr.trim().replace(/^nimbus-display: /, '') || `X failed to start (${code}).`,
  };
}

/** Read by login shells, so programs started in the Terminal find X. */
const PROFILE = '/etc/profile.d/nimbus-x.sh';
const PROFILE_TEXT =
  '# Written by Nimbus while X runs, so programs started from a shell find it.\n' +
  'export DISPLAY=:0\n' +
  'export XENVIRONMENT=/etc/X11/Xresources\n';

/** Lets shells opened from now on start X programs. */
export async function shareDisplay(): Promise<void> {
  await machine.agent.exec(`cat > ${PROFILE}`, { stdin: PROFILE_TEXT });
}

export async function xRunning(): Promise<boolean> {
  const { code, stdout } = await machine.agent.exec(`${COMMAND} status`);
  return code === 0 && stdout.trim() === 'running';
}

/** What X logged as it last started. */
const X_LOG = '/run/nimbus-display/Xorg.log';
/** Mesa's software renderer, which X loads for OpenGL as it starts. */
const SOFTWARE_GL = '/usr/lib/dri/swrast_dri.so';

/**
 * Whether X started before the software renderer was installed, so it
 * offers programs no OpenGL until it restarts.
 */
export async function xLacksGl(): Promise<boolean> {
  const { stdout } = await machine.agent.exec(
    `[ -e ${SOFTWARE_GL} ] && grep -q 'GLX: could not load software renderer' ${X_LOG} && echo stale`,
  );
  return stdout.trim() === 'stale';
}

/** Stops X, and every program in it. */
export async function stopX(): Promise<void> {
  await machine.agent.exec(`${COMMAND} stop`);
}

export async function resizeX(size: ScreenSize): Promise<void> {
  await machine.agent.exec(`${COMMAND} resize ${size.width} ${size.height}`);
}

/** The text on the guest's clipboard ('' when there is none or X is not running). */
export async function readGuestClipboard(): Promise<string> {
  const { code, stdout } = await machine.agent.exec(`${COMMAND} clipboard get`);
  return code === 0 ? stdout : '';
}

export async function writeGuestClipboard(text: string): Promise<void> {
  await machine.agent.exec(`${COMMAND} clipboard set`, { stdin: text });
}
