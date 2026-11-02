import {
  CanvasTexture,
  DataTexture,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  type Texture,
} from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { halvePixels, limitTextureSize } from './textureLimit';

const drawImage = vi.fn();

function canvas(width: number, height: number): HTMLCanvasElement {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  return element;
}

function textured(texture: Texture): Mesh {
  return new Mesh(new PlaneGeometry(), new MeshStandardMaterial({ map: texture }));
}

describe('limitTextureSize', () => {
  beforeEach(() => {
    drawImage.mockClear();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage,
      clearRect: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
  });

  it('scales big canvases down to the limit, keeping their shape', () => {
    const big = new CanvasTexture(canvas(2048, 1024));
    const small = new CanvasTexture(canvas(512, 512));
    const root = new Group().add(textured(big), textured(small));
    expect(limitTextureSize(root, 1024)).toBe(1);
    const image = big.image;
    expect([image.width, image.height]).toEqual([1024, 512]);
    expect(small.image.width).toBe(512);
  });

  it('copies a canvas painted again when its texture is flagged', () => {
    const painted = canvas(1600, 800);
    const texture = new CanvasTexture(painted);
    const clone = texture.clone();
    limitTextureSize(new Group().add(textured(texture), textured(clone)), 800);
    expect(drawImage).toHaveBeenCalledTimes(1);
    const version = texture.version;
    texture.needsUpdate = true;
    expect(drawImage).toHaveBeenCalledTimes(2);
    expect(drawImage).toHaveBeenLastCalledWith(painted, 0, 0, 800, 400);
    expect(texture.version).toBe(version + 1);
    clone.needsUpdate = true;
    expect(drawImage).toHaveBeenCalledTimes(3);
  });

  it('does nothing without a limit', () => {
    const big = new CanvasTexture(canvas(4096, 4096));
    expect(limitTextureSize(new Group().add(textured(big)), 0)).toBe(0);
  });
});

describe('halvePixels', () => {
  it('averages 2x2 blocks until the pixels fit', () => {
    const data = new Uint8Array(4 * 2 * 4);
    // The top row alternates black and grey; the bottom row is clear.
    data.set([0, 0, 0, 255, 200, 200, 200, 255, 0, 0, 0, 255, 200, 200, 200, 255], 0);
    const half = halvePixels({ data, width: 4, height: 2 }, 2);
    expect([half.width, half.height]).toEqual([2, 1]);
    expect([...half.data.slice(0, 4)]).toEqual([50, 50, 50, 128]);
  });

  it('limits pixel data textures too', () => {
    const texture = new DataTexture(new Uint8Array(2048 * 512 * 4), 2048, 512);
    expect(limitTextureSize(new Group().add(textured(texture)), 1024)).toBe(1);
    expect([texture.image.width, texture.image.height]).toEqual([1024, 256]);
  });
});
