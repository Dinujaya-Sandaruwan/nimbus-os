/**
 * Keyboard and pointer state for a game, read during its updates. Keys are
 * KeyboardEvent codes ("ArrowLeft", "Space", "KeyZ"). A press counts once:
 * it is cleared after the update that first sees it.
 */
export class Input {
  private readonly down = new Set<string>();
  private readonly hits = new Set<string>();

  /**
   * Pointer position in the game's own coordinates, and the mouse button
   * last pressed (0 main, 1 middle, 2 secondary).
   */
  readonly pointer = { x: 0, y: 0, down: false, inside: false, button: 0 };
  private pointerHit = false;
  private pointerRelease = false;

  /** Whether any of the keys is held down. */
  held(...codes: string[]): boolean {
    return codes.some((code) => this.down.has(code));
  }

  /** Whether any of the keys went down since the last update. */
  pressed(...codes: string[]): boolean {
    return codes.some((code) => this.hits.has(code));
  }

  /** Whether the pointer went down since the last update. */
  get clicked(): boolean {
    return this.pointerHit;
  }

  /** Whether the pointer came up since the last update. */
  get released(): boolean {
    return this.pointerRelease;
  }

  /** -1, 0 or 1 along an axis, from two sets of keys. */
  axis(negative: string[], positive: string[]): number {
    return (this.held(...positive) ? 1 : 0) - (this.held(...negative) ? 1 : 0);
  }

  keyDown(code: string): void {
    if (!this.down.has(code)) this.hits.add(code);
    this.down.add(code);
  }

  keyUp(code: string): void {
    this.down.delete(code);
  }

  pointerMove(x: number, y: number, inside = true): void {
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.inside = inside;
  }

  pointerDown(x: number, y: number, button = 0): void {
    this.pointerMove(x, y);
    this.pointer.button = button;
    this.pointer.down = true;
    this.pointerHit = true;
  }

  pointerUp(x: number, y: number): void {
    this.pointerMove(x, y);
    this.pointer.down = false;
    this.pointerRelease = true;
  }

  /** Forgets this step's presses; the loop calls it after each update. */
  endStep(): void {
    this.hits.clear();
    this.pointerHit = false;
    this.pointerRelease = false;
  }

  /** Lets go of everything, e.g. when the window loses focus. */
  releaseAll(): void {
    this.down.clear();
    this.hits.clear();
    this.pointer.down = false;
    this.pointerHit = false;
    this.pointerRelease = false;
  }
}
