/**
 * The line protocol of nimbus-wm, the guest window manager
 * (tools/image/wm/nimbus-wm.c lists it). Ids are X window ids.
 */

export interface XRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface XWindowInfo extends XRect {
  id: number;
  title: string;
  /** WM_CLASS: the program's class (e.g. "XTerm") and instance ("xterm"). */
  class: string;
  instance: string;
  pid: number;
  /** The window it is a dialog of (0: none). */
  for: number;
  type: 'normal' | 'dialog' | 'utility' | 'splash';
  /** False when the program draws its own title bar (or wants none). */
  decorated: boolean;
  hidden: boolean;
  minW?: number;
  minH?: number;
  maxW?: number;
  maxH?: number;
}

export type WmEvent =
  /** The connection (re)started; every window and popup is reported again. */
  | { t: 'reset'; w: number; h: number }
  /** The report after "reset" is complete: windows it left out are gone. */
  | { t: 'synced' }
  | { t: 'screen'; w: number; h: number }
  | ({ t: 'window' } & XWindowInfo)
  /** "app": the program moved or resized itself; "host": we did. */
  | ({ t: 'geom'; id: number; why: 'app' | 'host' } & XRect)
  | { t: 'icon'; id: number; w: number; h: number; rgba: string }
  | ({ t: 'popup'; id: number } & XRect)
  | { t: 'gone'; id: number }
  /** The X cursor name (e.g. "xterm", "hand2"; "" for the default). */
  | { t: 'cursor'; name: string }
  | {
      t: 'request';
      id: number;
      what: 'activate' | 'minimize' | 'maximize' | 'fullscreen' | 'move';
      state?: 'on' | 'off' | 'toggle';
      /** For "move": 0-7 are resize edges clockwise from top left, 8 moves, 11 cancels. */
      edge?: number;
    };

const EVENTS = new Set([
  'reset',
  'synced',
  'screen',
  'window',
  'geom',
  'icon',
  'popup',
  'gone',
  'cursor',
  'request',
]);

export function parseEvent(line: string): WmEvent | null {
  try {
    const value: unknown = JSON.parse(line);
    if (typeof value !== 'object' || value === null) return null;
    const t = (value as { t?: unknown }).t;
    return typeof t === 'string' && EVENTS.has(t) ? (value as WmEvent) : null;
  } catch {
    return null;
  }
}

export type WmCommand =
  | { kind: 'sync' }
  | ({ kind: 'place'; id: number } & XRect)
  /** Top first. */
  | { kind: 'stack'; ids: number[] }
  | { kind: 'focus'; id: number }
  | { kind: 'show' | 'hide' | 'close' | 'kill'; id: number };

export function encodeCommand(command: WmCommand): string {
  switch (command.kind) {
    case 'sync':
      return 'sync';
    case 'place': {
      const { id, x, y, w, h } = command;
      return `place ${id} ${Math.round(x)} ${Math.round(y)} ${Math.round(w)} ${Math.round(h)}`;
    }
    case 'stack':
      return `stack ${command.ids.join(' ')}`;
    default:
      return `${command.kind} ${command.id}`;
  }
}

/** Splits a stream of text into lines, keeping a partial last line for later. */
export class LineSplitter {
  private rest = '';
  private readonly decoder = new TextDecoder();

  push(data: Uint8Array): string[] {
    const text = this.rest + this.decoder.decode(data, { stream: true });
    const lines = text.split('\n');
    this.rest = lines.pop() ?? '';
    return lines.filter(Boolean);
  }
}
