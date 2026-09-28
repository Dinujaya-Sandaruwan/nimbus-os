/**
 * The GPU side of rendering, on WebGL2. Pictures become textures, layers
 * are drawn through their Motion matrix into offscreen targets, blended
 * onto each other, run through effect passes, and finally shown on a
 * canvas. Every target is stored top row first (image space, y down) and
 * holds premultiplied colour; only `present` flips for the screen.
 */
import type { Picture } from '../media/frames';
import { BLEND_SHADER, blendIndex } from './blend';
import type { Matrix } from './layers';

/** A texture with a framebuffer to draw into it. */
export interface Target {
  texture: WebGLTexture;
  framebuffer: WebGLFramebuffer;
  width: number;
  height: number;
}

export type Uniform = number | boolean | readonly number[];

/** Draws a unit quad; `u_matrix` places it in the target, in pixels. */
const QUAD_VERTEX = /* glsl */ `#version 300 es
in vec2 a_unit;
out vec2 v_uv;
uniform mat3 u_matrix;
uniform vec2 u_target;
uniform float u_flip;
void main() {
  v_uv = a_unit;
  vec2 p = (u_matrix * vec3(a_unit, 1.0)).xy / u_target * 2.0 - 1.0;
  gl_Position = vec4(p.x, p.y * u_flip, 0.0, 1.0);
}
`;

const COPY_SHADER = /* glsl */ `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_input;
uniform float u_opacity;
void main() { outColor = texture(u_input, v_uv) * u_opacity; }
`;

/** Whole-target passes: effects read `u_input` (and others) and write every pixel. */
export const PASS_HEADER = /* glsl */ `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_input;
uniform vec2 u_size;
`;

interface Program {
  program: WebGLProgram;
  uniforms: Map<string, WebGLUniformLocation | null>;
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('WebGL could not make a shader.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? '';
    gl.deleteShader(shader);
    throw new Error(`A Montage shader didn't compile: ${log}`);
  }
  return shader;
}

export class Compositor {
  readonly gl: WebGL2RenderingContext;
  private readonly programs = new Map<string, Program>();
  private readonly free: Target[] = [];
  private readonly quad: WebGLVertexArrayObject;
  /** One texture per picture source; readers reuse canvases, so each draw uploads again. */
  private readonly pictures = new WeakMap<object, WebGLTexture>();
  /** Lookup tables' textures, the most recently used last. */
  private readonly tables = new Map<Float32Array, WebGLTexture>();

  constructor(readonly canvas: HTMLCanvasElement | OffscreenCanvas) {
    const options: WebGLContextAttributes = {
      alpha: false,
      antialias: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: true,
    };
    // Each canvas kind has its own getContext overload; the union has neither.
    const gl =
      canvas instanceof OffscreenCanvas
        ? canvas.getContext('webgl2', options)
        : canvas.getContext('webgl2', options);
    if (!gl) throw new Error('This browser has no WebGL2, which Montage needs to show video.');
    this.gl = gl;
    const quad = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.quad = quad;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.disable(gl.BLEND);
  }

  private programFor(fragment: string): Program {
    let found = this.programs.get(fragment);
    if (found) return found;
    const { gl } = this;
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, QUAD_VERTEX));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment));
    gl.bindAttribLocation(program, 0, 'a_unit');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(`A Montage shader didn't link: ${gl.getProgramInfoLog(program) ?? ''}`);
    found = { program, uniforms: new Map() };
    this.programs.set(fragment, found);
    return found;
  }

  private location(program: Program, name: string) {
    if (!program.uniforms.has(name))
      program.uniforms.set(name, this.gl.getUniformLocation(program.program, name));
    return program.uniforms.get(name) ?? null;
  }

  private newTexture(): WebGLTexture {
    const { gl } = this;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  /** A blank target of a size, reused from ones released earlier. */
  target(width: number, height: number): Target {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    const index = this.free.findIndex((t) => t.width === w && t.height === h);
    const reused = index >= 0 ? this.free.splice(index, 1)[0] : undefined;
    const target = reused ?? this.makeTarget(w, h);
    this.clear(target);
    return target;
  }

  private makeTarget(width: number, height: number): Target {
    const { gl } = this;
    const texture = this.newTexture();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, framebuffer, width, height };
  }

  /** Hands a target back for reuse; a handful of spares are kept. */
  release(target: Target) {
    this.free.push(target);
    while (this.free.length > 12) {
      const old = this.free.shift();
      if (!old) break;
      this.gl.deleteTexture(old.texture);
      this.gl.deleteFramebuffer(old.framebuffer);
    }
  }

  clear(target: Target, color: readonly [number, number, number, number] = [0, 0, 0, 0]) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, target.width, target.height);
    gl.clearColor(color[0], color[1], color[2], color[3]);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  /** A texture holding the picture as it is now. */
  upload(picture: Picture): WebGLTexture {
    const { gl } = this;
    let texture = this.pictures.get(picture.image);
    if (!texture) {
      texture = this.newTexture();
      this.pictures.set(picture.image, texture);
    }
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture.image);
    return texture;
  }

  /**
   * A texture of `width` × `height` RGBA floats, e.g. a colour lookup
   * table. Each array is uploaded once, so callers keep it while it holds.
   */
  table(data: Float32Array, width: number, height: number): WebGLTexture {
    const { gl } = this;
    let texture = this.tables.get(data);
    if (texture) {
      this.tables.delete(data);
      this.tables.set(data, texture);
      return texture;
    }
    texture = this.newTexture();
    // Tables aren't colours with alpha; premultiplying would change them.
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.FLOAT, data);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    this.tables.set(data, texture);
    for (const [old, oldTexture] of this.tables) {
      if (this.tables.size <= 16) break;
      this.tables.delete(old);
      gl.deleteTexture(oldTexture);
    }
    return texture;
  }

  /** Runs a fragment shader over the whole of `out`, reading `inputs` (u_input, u_input1, …). */
  pass(
    fragment: string,
    inputs: (Target | WebGLTexture)[],
    uniforms: Record<string, Uniform>,
    out: Target,
  ) {
    const unit: Matrix = [out.width, 0, 0, out.height, 0, 0];
    this.drawQuad(fragment, inputs, { u_size: [out.width, out.height], ...uniforms }, unit, out);
  }

  /** Draws a texture of `width`×`height` source pixels through `matrix` onto `out`. */
  drawTransformed(
    input: Target | WebGLTexture,
    width: number,
    height: number,
    matrix: Matrix,
    opacity: number,
    out: Target,
  ) {
    // Scale the unit quad up to the source size, then apply Motion.
    const m: Matrix = [
      matrix[0] * width,
      matrix[1] * width,
      matrix[2] * height,
      matrix[3] * height,
      matrix[4],
      matrix[5],
    ];
    this.drawQuad(COPY_SHADER, [input], { u_opacity: opacity }, m, out);
  }

  /** Mixes `layer` onto `base` into `out`, all the same size. */
  blend(base: Target, layer: Target, mode: string, opacity: number, out: Target) {
    this.pass(BLEND_SHADER, [base, layer], { i_mode: blendIndex(mode), u_opacity: opacity }, out);
  }

  /**
   * Shows a target on the canvas, fitted inside it and flipped the right way
   * up, over black.
   */
  present(target: Target) {
    const { gl, canvas } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const fit = Math.min(canvas.width / target.width, canvas.height / target.height);
    const w = target.width * fit;
    const h = target.height * fit;
    const m: Matrix = [w, 0, 0, h, (canvas.width - w) / 2, (canvas.height - h) / 2];
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.drawQuad(COPY_SHADER, [target], { u_opacity: 1 }, m, null);
    gl.disable(gl.BLEND);
  }

  /** The target's pixels, top row first, straight from the GPU. */
  read(target: Target): Uint8ClampedArray {
    const { gl } = this;
    const pixels = new Uint8ClampedArray(target.width * target.height * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.readPixels(0, 0, target.width, target.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return pixels;
  }

  /** The target's pixels shrunk to at most `maxWidth` across, for analysing rather than showing. */
  readScaled(
    target: Target,
    maxWidth: number,
  ): { pixels: Uint8ClampedArray; width: number; height: number } {
    const k = Math.min(1, maxWidth / target.width);
    if (k === 1) return { pixels: this.read(target), width: target.width, height: target.height };
    const width = Math.max(1, Math.round(target.width * k));
    const height = Math.max(1, Math.round(target.height * k));
    const small = this.target(width, height);
    try {
      this.clear(small);
      this.drawTransformed(target, target.width, target.height, [k, 0, 0, k, 0, 0], 1, small);
      return { pixels: this.read(small), width, height };
    } finally {
      this.release(small);
    }
  }

  private drawQuad(
    fragment: string,
    inputs: (Target | WebGLTexture)[],
    uniforms: Record<string, Uniform>,
    matrix: Matrix,
    out: Target | null,
  ) {
    const { gl } = this;
    const program = this.programFor(fragment);
    gl.useProgram(program.program);
    const width = out ? out.width : this.canvas.width;
    const height = out ? out.height : this.canvas.height;
    if (out) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, out.framebuffer);
      gl.viewport(0, 0, width, height);
    }
    const names = fragment.includes('u_base') ? ['u_base', 'u_layer'] : null;
    inputs.forEach((input, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, 'texture' in input ? input.texture : input);
      const name = names?.[i] ?? (i === 0 ? 'u_input' : `u_input${String(i)}`);
      gl.uniform1i(this.location(program, name), i);
    });
    gl.uniformMatrix3fv(this.location(program, 'u_matrix'), false, [
      matrix[0],
      matrix[1],
      0,
      matrix[2],
      matrix[3],
      0,
      matrix[4],
      matrix[5],
      1,
    ]);
    gl.uniform2f(this.location(program, 'u_target'), width, height);
    gl.uniform1f(this.location(program, 'u_flip'), out ? 1 : -1);
    for (const [name, value] of Object.entries(uniforms)) this.setUniform(program, name, value);
    gl.bindVertexArray(this.quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }

  private setUniform(program: Program, name: string, value: Uniform) {
    const { gl } = this;
    const at = this.location(program, name);
    if (!at) return;
    if (typeof value === 'boolean') gl.uniform1i(at, value ? 1 : 0);
    else if (typeof value === 'number') {
      if (name.startsWith('i_')) gl.uniform1i(at, value);
      else gl.uniform1f(at, value);
    } else if (value.length === 2) gl.uniform2fv(at, value);
    else if (value.length === 3) gl.uniform3fv(at, value);
    else if (value.length === 4) gl.uniform4fv(at, value);
    else gl.uniform1fv(at, value);
  }

  dispose() {
    const { gl } = this;
    for (const target of this.free) {
      gl.deleteTexture(target.texture);
      gl.deleteFramebuffer(target.framebuffer);
    }
    this.free.length = 0;
    for (const { program } of this.programs.values()) gl.deleteProgram(program);
    this.programs.clear();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
