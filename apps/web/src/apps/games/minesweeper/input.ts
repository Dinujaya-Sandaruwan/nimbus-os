import { Input } from '../engine';

export interface BoardEvents {
  pointerDown(x: number, y: number, button: number): void;
  pointerMove(x: number, y: number, inside: boolean): void;
  pointerUp(x: number, y: number): void;
  keyDown(code: string): void;
  cancel(): void;
}

/**
 * Input that also passes each event straight on as it happens. Minesweeper
 * waits for clicks rather than running every frame, so its loop is
 * stopped most of the time and would never see them in an update.
 */
export class EventInput extends Input {
  constructor(private readonly events: BoardEvents) {
    super();
  }

  override pointerDown(x: number, y: number, button = 0): void {
    super.pointerDown(x, y, button);
    this.events.pointerDown(x, y, button);
  }

  override pointerMove(x: number, y: number, inside = true): void {
    super.pointerMove(x, y, inside);
    this.events.pointerMove(x, y, inside);
  }

  override pointerUp(x: number, y: number): void {
    super.pointerUp(x, y);
    this.events.pointerUp(x, y);
  }

  override keyDown(code: string): void {
    super.keyDown(code);
    this.events.keyDown(code);
  }

  override releaseAll(): void {
    super.releaseAll();
    this.events.cancel();
  }
}
