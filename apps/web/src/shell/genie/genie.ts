/**
 * The "genie" minimise effect, rendered with WebGL.
 *
 * A snapshot of the window is drawn on a mesh of thin horizontal strips.
 * The vertex shader bends the lower part of the window into a funnel that
 * ends at the dock icon, then slides the whole image down through it.
 * Everything is computed in a "dock at the bottom" frame and rotated for
 * docks on the left or right.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type DockEdge = 'bottom' | 'left' | 'right';

const ROWS = 72;

const VERTEX_SHADER = `
attribute vec2 a_uv;
uniform vec4 u_from;     // window: x, y, width, height (dock-down frame)
uniform vec4 u_to;       // icon:   x, y, width, height (dock-down frame)
uniform float u_t;       // 0 = window, 1 = inside the icon
uniform vec2 u_screen;   // size of the dock-down frame
uniform int u_edge;      // 0 bottom, 1 left, 2 right
varying vec2 v_uv;

void main() {
  float bend = clamp(u_t / 0.42, 0.0, 1.0);
  float slide = clamp((u_t - 0.28) / 0.72, 0.0, 1.0);
  slide = slide * slide * (3.0 - 2.0 * slide);

  float yStart = u_from.y + a_uv.y * u_from.w;
  float yEnd = u_to.y + a_uv.y * u_to.w;
  float y = mix(yStart, yEnd, slide);

  // How far down the funnel this row is: 0 at the window's top edge,
  // 1 at the icon. Rows closer to the dock are squeezed more.
  float k = smoothstep(u_from.y, u_to.y, y);
  float squeeze = mix(k * bend, 1.0, slide * slide);
  squeeze = squeeze * squeeze * (3.0 - 2.0 * squeeze);

  float left = mix(u_from.x, u_to.x, squeeze);
  float right = mix(u_from.x + u_from.z, u_to.x + u_to.z, squeeze);
  float x = mix(left, right, a_uv.x);

  vec2 p = vec2(x, y);
  // Rotate back from the dock-down frame to the screen.
  if (u_edge == 1) p = vec2(u_screen.y - p.y, p.x);
  else if (u_edge == 2) p = vec2(p.y, u_screen.x - p.x);
  vec2 screen = u_edge == 0 ? u_screen : u_screen.yx;

  gl_Position = vec4(p.x / screen.x * 2.0 - 1.0, 1.0 - p.y / screen.y * 2.0, 0.0, 1.0);
  // The image is laid out in screen space, so rotate its coordinates too.
  if (u_edge == 1) v_uv = vec2(1.0 - a_uv.y, a_uv.x);
  else if (u_edge == 2) v_uv = vec2(a_uv.y, 1.0 - a_uv.x);
  else v_uv = a_uv;
}`;

// highp to match the vertex shader: uniforms shared between both stages
// must be declared with the same precision.
const FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D u_image;
uniform float u_t;
varying vec2 v_uv;
void main() {
  vec4 color = texture2D(u_image, v_uv);
  float fade = 1.0 - smoothstep(0.82, 1.0, u_t);
  gl_FragColor = color * fade;
}`;

/** Converts a screen rect into the frame where the dock is at the bottom. */
export function toDockFrame(
  rect: Rect,
  edge: DockEdge,
  screen: { width: number; height: number },
): Rect {
  if (edge === 'bottom') return rect;
  if (edge === 'left') {
    // Dock on the left: screen x decreases towards the dock -> frame y.
    return {
      x: rect.y,
      y: screen.width - (rect.x + rect.width),
      width: rect.height,
      height: rect.width,
    };
  }
  return {
    x: screen.height - (rect.y + rect.height),
    y: rect.x,
    width: rect.height,
    height: rect.width,
  };
}

interface GlState {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  texture: WebGLTexture;
  indexCount: number;
}

let state: GlState | null = null;
/** Set once WebGL setup has failed, so it is not retried on every call. */
let unavailable = false;

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Cannot create shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader compilation failed');
  }
  return shader;
}

function setup(): GlState | null {
  if (state) return state;
  if (unavailable) return null;
  try {
    state = createState();
  } catch {
    state = null;
  }
  if (!state) unavailable = true;
  return state;
}

function createState(): GlState | null {
  const canvas = document.createElement('canvas');
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100vw',
    height: '100vh',
    zIndex: '5500',
    pointerEvents: 'none',
    display: 'none',
  });
  document.body.appendChild(canvas);
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: true });
  if (!gl) {
    canvas.remove();
    return null;
  }
  try {
    return initialise(canvas, gl);
  } catch (error) {
    canvas.remove();
    throw error;
  }
}

function initialise(canvas: HTMLCanvasElement, gl: WebGLRenderingContext): GlState {
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) ?? 'Program link failed');
  }
  gl.useProgram(program);

  // Two columns of vertices per row are enough: rows stay straight lines.
  const uvs: number[] = [];
  for (let row = 0; row <= ROWS; row++) {
    const v = row / ROWS;
    uvs.push(0, v, 1, v);
  }
  const indices: number[] = [];
  for (let row = 0; row < ROWS; row++) {
    const a = row * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const uvBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uvs), gl.STATIC_DRAW);
  const location = gl.getAttribLocation(program, 'a_uv');
  gl.enableVertexAttribArray(location);
  gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);
  const indexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  return { canvas, gl, program, texture, indexCount: indices.length };
}

export function genieSupported(): boolean {
  return setup() !== null;
}

interface GenieOptions {
  image: TexImageSource;
  from: Rect;
  to: Rect;
  edge: DockEdge;
  /** true plays the effect backwards (restoring a window). */
  reverse?: boolean;
  duration?: number;
  /** Development aid: hold the animation at this progress. */
  freezeAt?: number;
}

/** How long a window takes to pour into the dock, and to come back: long enough to follow it. */
export const GENIE_MINIMISE_MS = 900;
export const GENIE_RESTORE_MS = 780;
/** The most one frame can move the animation on, so a slow frame doesn't skip part of it. */
const LONGEST_FRAME_MS = 34;

/** How far into the animation it is after a frame `gap` ms after the last. */
export function advanceGenie(elapsed: number, gap: number): number {
  return elapsed + Math.min(gap, LONGEST_FRAME_MS);
}

/** Ends the animation in progress: there's one canvas, and a second loop would fight over it. */
let stopPlaying: (() => void) | null = null;

/** Plays the effect; resolves when the animation has finished or another has replaced it. */
export function playGenie({
  image,
  from,
  to,
  edge,
  reverse = false,
  duration = GENIE_MINIMISE_MS,
  freezeAt,
}: GenieOptions): Promise<void> {
  const gl = setup();
  if (!gl) return Promise.resolve();
  stopPlaying?.();
  const { canvas, gl: ctx, program, texture, indexCount } = gl;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  canvas.style.display = 'block';
  ctx.viewport(0, 0, canvas.width, canvas.height);

  ctx.bindTexture(ctx.TEXTURE_2D, texture);
  ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, ctx.RGBA, ctx.UNSIGNED_BYTE, image);

  const screen = { width, height };
  const frameScreen = edge === 'bottom' ? screen : { width: height, height: width };
  const f = toDockFrame(from, edge, screen);
  const t = toDockFrame(to, edge, screen);
  const uniform = (name: string) => ctx.getUniformLocation(program, name);
  ctx.uniform4f(uniform('u_from'), f.x, f.y, f.width, f.height);
  ctx.uniform4f(uniform('u_to'), t.x, t.y, t.width, t.height);
  ctx.uniform2f(uniform('u_screen'), frameScreen.width, frameScreen.height);
  ctx.uniform1i(uniform('u_edge'), edge === 'bottom' ? 0 : edge === 'left' ? 1 : 2);
  const progress = uniform('u_t');

  return new Promise((resolve) => {
    let stopped = false;
    const stop = () => {
      stopped = true;
      stopPlaying = null;
      resolve();
    };
    stopPlaying = stop;
    // The clock starts on the first frame drawn: uploading the picture and
    // hiding the window can hold that frame back by a good part of the effect.
    let last: number | null = null;
    let elapsed = 0;
    const frame = (now: number) => {
      if (stopped) return;
      if (last !== null) elapsed = advanceGenie(elapsed, now - last);
      last = now;
      const linear = Math.min(1, elapsed / duration);
      const eased = linear < 0.5 ? 2 * linear * linear : 1 - (-2 * linear + 2) ** 2 / 2;
      ctx.clearColor(0, 0, 0, 0);
      ctx.clear(ctx.COLOR_BUFFER_BIT);
      ctx.uniform1f(progress, freezeAt ?? (reverse ? 1 - eased : eased));
      ctx.drawElements(ctx.TRIANGLES, indexCount, ctx.UNSIGNED_SHORT, 0);
      if (linear < 1) {
        requestAnimationFrame(frame);
      } else {
        canvas.style.display = 'none';
        stop();
      }
    };
    requestAnimationFrame(frame);
  });
}
