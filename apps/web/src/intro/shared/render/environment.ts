import {
  BackSide,
  BoxGeometry,
  Color,
  type ColorRepresentation,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  type Texture,
  type WebGLRenderer,
} from 'three';

export interface GlowPanel {
  color: string;
  intensity: number;
  position: [number, number, number];
  size: [number, number];
}

/**
 * Bakes a tiny stand-in of the room (a box in the colour of its walls, plus a few glowing panels where
 * the real light sources are) into a prefiltered environment map. Glass,
 * metal and glossy plastic then reflect a believable room instead of a
 * studio, at the cost of one cube render at startup.
 */
export function bakeEnvironment(
  renderer: WebGLRenderer,
  panels: GlowPanel[],
  walls: ColorRepresentation = '#07080c',
): Texture {
  const scene = new Scene();
  const room = new Mesh(
    new BoxGeometry(6, 3, 6),
    new MeshBasicMaterial({ color: new Color(walls), side: BackSide }),
  );
  room.position.y = 1.5;
  scene.add(room);

  const plane = new PlaneGeometry(1, 1);
  for (const panel of panels) {
    const material = new MeshBasicMaterial({
      color: new Color(panel.color).multiplyScalar(panel.intensity),
    });
    const mesh = new Mesh(plane, material);
    mesh.position.set(...panel.position);
    mesh.scale.set(panel.size[0], panel.size[1], 1);
    mesh.lookAt(0, 1.4, 0);
    scene.add(mesh);
  }

  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(scene, 0.035, 0.1, 20);
  generator.dispose();
  scene.traverse((object) => {
    if (object instanceof Mesh) {
      (object.material as MeshBasicMaterial).dispose();
    }
  });
  room.geometry.dispose();
  plane.dispose();
  return target.texture;
}
