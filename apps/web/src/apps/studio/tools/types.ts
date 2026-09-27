/**
 * What a tool gets to work with. The viewport turns pointer events into
 * document coordinates and hands them to the current tool, which returns a
 * session that follows the drag until the pointer comes up.
 */
import type { Point } from '../engine/pixels';
import type { Studio, StudioStore } from '../state/store';
import type { Size } from '../state/view';

export interface ToolPointer {
  /** Document coordinates, unrounded. */
  point: Point;
  /** Viewport coordinates. */
  screen: Point;
  /** 0–1; 1 for a mouse. */
  pressure: number;
  shift: boolean;
  alt: boolean;
  /** Ctrl or ⌘. */
  mod: boolean;
  /** Clicks in a row, for double-clicks. */
  detail: number;
}

export interface ToolApi {
  store: StudioStore;
  windowId: string;
  /** The viewport's size on screen. */
  viewport: () => Size;
}

export interface ToolSession {
  move?: (pointer: ToolPointer) => void;
  up?: (pointer: ToolPointer) => void;
  /** The drag was interrupted (Escape, lost capture). */
  cancel?: () => void;
}

export interface Tool {
  /** CSS cursor over the canvas. */
  cursor?: (state: Studio, pointer: ToolPointer | null) => string;
  down: (api: ToolApi, pointer: ToolPointer) => ToolSession | null | undefined;
  /** Pointer moving with no button down. */
  hover?: (api: ToolApi, pointer: ToolPointer) => void;
  /** Enter: finish a pending interaction. */
  commit?: (api: ToolApi) => void;
  /** Escape: abandon a pending interaction. */
  cancel?: (api: ToolApi) => void;
  /** Keys while this tool is current; true when handled. */
  key?: (api: ToolApi, event: KeyboardEvent) => boolean;
  /** Called when another tool is picked, to tidy up. */
  deactivate?: (api: ToolApi) => void;
}

/** Shows a message in the status bar for a few seconds. */
export function notify(api: ToolApi, message: string): void {
  api.store.getState().setStatus(message);
}
