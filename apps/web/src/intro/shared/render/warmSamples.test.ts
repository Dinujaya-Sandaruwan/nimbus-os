import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { describe, expect, it, vi } from 'vitest';

import { oneForEachMaterial, warmSamples } from './warmSamples';

const camera = new PerspectiveCamera();
const geometry = new BoxGeometry();

function fakeRenderer(onRender: (scene: Scene) => void = () => undefined) {
  const targets: (WebGLRenderTarget | null)[] = [];
  let current: WebGLRenderTarget | null = null;
  const renderer = {
    shadowMap: { needsUpdate: true },
    getContext: () => ({
      SYNC_GPU_COMMANDS_COMPLETE: 1,
      SYNC_STATUS: 2,
      SIGNALED: 3,
      fenceSync: () => ({}),
      flush: () => undefined,
      isContextLost: () => false,
      getSyncParameter: () => 3,
      deleteSync: () => undefined,
    }),
    getRenderTarget: () => current,
    setRenderTarget: (target: WebGLRenderTarget | null) => {
      current = target;
    },
    render: (scene: Scene) => {
      targets.push(current);
      onRender(scene);
    },
  };
  return { renderer: renderer as unknown as WebGLRenderer, targets };
}

function shownMeshes(scene: Scene): string[] {
  const names: string[] = [];
  scene.traverseVisible((object) => {
    if (object instanceof Mesh) names.push(object.name);
  });
  return names;
}

function roomOfThree(): Scene {
  const shared = new MeshBasicMaterial();
  const scene = new Scene();
  const group = new Group();
  const a = new Mesh(geometry, shared);
  a.name = 'a';
  const b = new Mesh(geometry, shared);
  b.name = 'b';
  const c = new Mesh(geometry, new MeshBasicMaterial());
  c.name = 'c';
  group.add(a, b);
  scene.add(group, c);
  return scene;
}

const idle = { busy: () => false, stopped: () => false };

describe('oneForEachMaterial', () => {
  it('picks one object for each material', () => {
    expect(oneForEachMaterial(roomOfThree(), camera).map((object) => object.name)).toEqual([
      'a',
      'c',
    ]);
  });

  it('leaves out what is hidden, on another layer, or a mirror', () => {
    const scene = new Scene();
    const hidden = new Mesh(geometry, new MeshBasicMaterial());
    hidden.visible = false;
    const elsewhere = new Mesh(geometry, new MeshBasicMaterial());
    elsewhere.layers.set(5);
    const mirror = new Mesh(geometry, new MeshBasicMaterial());
    (mirror as unknown as { isReflector: boolean }).isReflector = true;
    scene.add(hidden, elsewhere, mirror);
    expect(oneForEachMaterial(scene, camera)).toEqual([]);
  });
});

describe('warmSamples', () => {
  it('draws each picked object alone, then puts the scene back', async () => {
    const scene = roomOfThree();
    const drawn: string[][] = [];
    const { renderer } = fakeRenderer((seen) => drawn.push(shownMeshes(seen)));
    await warmSamples(renderer, scene, camera, 0, idle);
    expect(drawn).toEqual([['a'], ['c']]);
    expect(shownMeshes(scene)).toEqual(['a', 'b', 'c']);
  });

  it('draws into its own target and leaves the renderer as it was', async () => {
    const { renderer, targets } = fakeRenderer();
    await warmSamples(renderer, roomOfThree(), camera, 0, idle);
    expect(targets.every((target) => target !== null)).toBe(true);
    expect(renderer.getRenderTarget()).toBeNull();
  });

  it('keeps shadow maps out of the draw, and still owed afterwards', async () => {
    const owed: boolean[] = [];
    const made = fakeRenderer(() => owed.push(made.renderer.shadowMap.needsUpdate));
    await warmSamples(made.renderer, roomOfThree(), camera, 0, idle);
    expect(owed).toEqual([false, false]);
    expect(made.renderer.shadowMap.needsUpdate).toBe(true);
  });

  it('stops when the room goes away', async () => {
    const render = vi.fn();
    const { renderer } = fakeRenderer(render);
    await warmSamples(renderer, roomOfThree(), camera, 0, {
      busy: () => false,
      stopped: () => render.mock.calls.length > 0,
    });
    expect(render).toHaveBeenCalledTimes(1);
  });
});
