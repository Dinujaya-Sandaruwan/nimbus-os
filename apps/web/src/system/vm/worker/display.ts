/**
 * The emulated VGA screen, drawn into canvases the page hands over as
 * OffscreenCanvases (one per Linux window, see Surfaces), and the keyboard
 * and mouse that go with it.
 *
 * v86's own screen adapter needs the DOM, so without a container it uses
 * a do-nothing adapter. The VGA device calls that adapter with ready-made
 * ImageData rectangles; replacing its methods is all it takes to draw them
 * here. The emulator only renders when asked (screen_fill_buffer), so a
 * machine whose display is not open spends nothing on it.
 */
import { Surfaces } from './surfaces';
import type { DisplayInput, DisplayState, SurfaceRect } from './types';
import type { V86Emulator, V86ScreenLayer } from './v86-internals';

/** Frames per second while a canvas or surface is attached. */
const FRAME_RATE = 30;

/**
 * Scancodes are sent a few at a time, as a keyboard would. Linux turns each
 * into three input events and keeps only 64 for each reader, so a longer
 * burst (keys held back while the page was busy, say) overflows before X
 * reads it, and X then drops every key in it.
 */
const KEY_BATCH = 8;
const KEY_GAP_MS = 10;

export class Display {
  private canvas: OffscreenCanvas | null = null;
  private context: OffscreenCanvasRenderingContext2D | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly surfaces = new Surfaces();
  private state: DisplayState = {
    graphical: false,
    width: 0,
    height: 0,
    absolute: false,
    memory: 0,
  };
  private buttons: [boolean, boolean, boolean] = [false, false, false];
  private keyQueue: number[] = [];
  private keyTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly machine: V86Emulator,
    private readonly onChange: (state: DisplayState) => void,
  ) {
    const screen = machine.screen_adapter;
    screen.set_mode = (graphical) => {
      this.update({ graphical });
    };
    screen.set_size_graphical = (width, height) => {
      this.update({ width, height });
      this.resizeCanvas();
    };
    screen.update_buffer = (layers) => {
      this.draw(layers);
    };
    machine.bus.register('vmware-absolute-mouse', (enabled) => {
      this.update({ absolute: enabled === true });
    });

    // A machine restored from a snapshot does not repeat the calls above:
    // v86 restores it before the emulator reports it has loaded.
    if (machine.v86?.cpu.devices.vmware?.absolute) this.state = { ...this.state, absolute: true };
    const vga = this.vga();
    if (vga) this.state = { ...this.state, memory: vga.vga_memory_size };
    if (vga?.graphical_mode && vga.svga_enabled) {
      this.state = {
        ...this.state,
        graphical: true,
        width: vga.svga_width,
        height: vga.svga_height,
      };
    }
  }

  get current(): DisplayState {
    return this.state;
  }

  /** Starts drawing into the canvas; replaces any canvas attached before. */
  attach(canvas: OffscreenCanvas): DisplayState {
    this.detach();
    this.canvas = canvas;
    this.context = canvas.getContext('2d', { alpha: false });
    this.resizeCanvas();
    this.start();
    return this.state;
  }

  detach(): void {
    this.canvas = null;
    this.context = null;
    this.releaseButtons();
    this.stopWhenIdle();
  }

  /** Shows a rectangle of the screen in the canvas (see Surfaces). */
  attachSurface(id: number, canvas: OffscreenCanvas, rect: SurfaceRect): void {
    this.surfaces.attach(id, canvas, rect);
    this.start();
  }

  moveSurface(id: number, rect: SurfaceRect): void {
    this.surfaces.move(id, rect);
  }

  freezeSurface(id: number, frozen: boolean): void {
    this.surfaces.freeze(id, frozen);
  }

  detachSurface(id: number): void {
    this.surfaces.detach(id);
    if (!this.surfaces.size) this.releaseButtons();
    this.stopWhenIdle();
  }

  /** Sends PS/2 set-1 scancodes (see the Display app's key map). */
  keys(codes: number[]): void {
    this.keyQueue.push(...codes);
    if (this.keyTimer === null) this.sendKeys();
  }

  pointer(input: DisplayInput): void {
    const bus = this.machine.bus;
    const { width, height } = this.state;
    if (input.x !== undefined && input.y !== undefined && width && height) {
      // Queues the position for the guest's vmmouse driver, which reads it once a
      // PS/2 packet (below) interrupts the guest.
      bus.send('mouse-absolute', [input.x, input.y, width, height]);
    }
    if (input.dx || input.dy) {
      // PS/2 counts up as positive.
      bus.send('mouse-delta', [input.dx ?? 0, -(input.dy ?? 0)]);
    }
    if (input.buttons) {
      const [left, middle, right] = input.buttons;
      if (left !== this.buttons[0] || middle !== this.buttons[1] || right !== this.buttons[2]) {
        this.buttons = [left, middle, right];
        bus.send('mouse-click', this.buttons);
      }
    }
    // v86 counts wheel steps up as positive.
    if (input.wheel) bus.send('mouse-wheel', [-input.wheel, 0]);
  }

  private sendKeys = () => {
    this.keyTimer = null;
    if (!this.keyQueue.length) return;
    for (const code of this.keyQueue.splice(0, KEY_BATCH))
      this.machine.bus.send('keyboard-code', code);
    // Keys that arrive before the gap is over wait for it too.
    this.keyTimer = setTimeout(this.sendKeys, KEY_GAP_MS);
  };

  private releaseButtons() {
    if (this.buttons.some(Boolean)) this.pointer({ buttons: [false, false, false] });
  }

  private vga() {
    return this.machine.v86?.cpu.devices.vga;
  }

  private update(change: Partial<DisplayState>) {
    const next = { ...this.state, ...change };
    if (
      next.graphical === this.state.graphical &&
      next.width === this.state.width &&
      next.height === this.state.height &&
      next.absolute === this.state.absolute &&
      next.memory === this.state.memory
    ) {
      return;
    }
    this.state = next;
    this.onChange(next);
  }

  private resizeCanvas() {
    const { canvas, state } = this;
    if (!canvas || !state.width || !state.height) return;
    if (canvas.width !== state.width) canvas.width = state.width;
    if (canvas.height !== state.height) canvas.height = state.height;
  }

  /** Starts rendering, with a full redraw when it was stopped. */
  private start() {
    if (this.timer !== null) return;
    this.vga()?.complete_redraw();
    this.tick();
  }

  private stopWhenIdle() {
    if (this.canvas || this.surfaces.size) return;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private draw(layers: V86ScreenLayer[]) {
    this.surfaces.draw(layers);
    const context = this.context;
    if (!context) return;
    for (const layer of layers) {
      context.putImageData(
        layer.image_data,
        layer.screen_x - layer.buffer_x,
        layer.screen_y - layer.buffer_y,
        layer.buffer_x,
        layer.buffer_y,
        layer.buffer_width,
        layer.buffer_height,
      );
    }
  }

  private tick = () => {
    this.vga()?.screen_fill_buffer();
    this.timer = setTimeout(this.tick, 1000 / FRAME_RATE);
  };
}
