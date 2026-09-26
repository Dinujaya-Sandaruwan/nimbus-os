/**
 * Starts and resizes the graphical desktop in the guest through
 * nimbus-display (tools/image/overlay/usr/local/sbin/nimbus-display).
 */
import { machine } from '@/system/vm/machine';

const COMMAND = '/usr/local/sbin/nimbus-display';

/** Largest screen: bochs-drm only offers modes that fit twice into the 16 MiB of video memory. */
export const MAX_SIZE = { width: 1920, height: 1080 };
/** Smallest screen bochs-drm offers, below any window size, so the screen always fits 1:1. */
export const MIN_SIZE = { width: 320, height: 200 };

export interface ScreenSize {
  width: number;
  height: number;
}

export type StartResult =
  | { ok: true }
  /** The machine predates the graphical desktop (older kernel and system). */
  | { ok: false; unsupported: true; message: string }
  | { ok: false; unsupported: false; message: string };

/**
 * The guest screen size for a window content box of the given size (CSS
 * pixels, not device pixels: every pixel costs emulator time).
 */
export function screenSizeFor(width: number, height: number): ScreenSize {
  const clamp = (value: number, min: number, max: number) =>
    Math.min(max, Math.max(min, Math.floor(value)));
  return {
    // Mode widths are kept to multiples of 8, as video modes usually are.
    width: clamp(width, MIN_SIZE.width, MAX_SIZE.width) & ~7,
    height: clamp(height, MIN_SIZE.height, MAX_SIZE.height) & ~1,
  };
}

function quote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

export async function startDesktop(user: string, size: ScreenSize): Promise<StartResult> {
  const { code, stderr } = await machine.agent.exec(
    `${COMMAND} start ${quote(user)} ${size.width} ${size.height}`,
  );
  if (code === 0) return { ok: true };
  if (code === 127 || stderr.includes('no graphics support')) {
    return {
      ok: false,
      unsupported: true,
      message:
        'This machine was created with an older system that has no graphical desktop. ' +
        'Resetting Nimbus in Settings installs the newer system.',
    };
  }
  return {
    ok: false,
    unsupported: false,
    message:
      stderr.trim().replace(/^nimbus-display: /, '') || `The desktop failed to start (${code}).`,
  };
}

export async function resizeDesktop(size: ScreenSize): Promise<void> {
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
