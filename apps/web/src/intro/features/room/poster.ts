import {
  Group,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
} from 'three';

import { POSTER, ROOM } from '@/intro/shared/layout';
import { glass, plastic, markLive } from '@/intro/shared/render/materials';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';
import { textureSettings } from '@/intro/shared/textures/canvas';

import sketchUrl from './assets/sketch-portrait.jpg';

const FRAME = 0.022;
/** The mat's border above and below the print; the sides take what the print's shape leaves. */
const MAT = 0.03;
/** Width over height of the sketch. */
const SKETCH_ASPECT = 723 / 1100;

/** The pencil sketch, loaded in the background; the mat shows bare until it arrives. */
function loadSketch(material: MeshStandardMaterial): void {
  new TextureLoader().load(sketchUrl, (texture: Texture) => {
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = textureSettings.anisotropy;
    material.map = texture;
    material.color.set('#eeece6');
    material.needsUpdate = true;
  });
}

/**
 * A framed pencil sketch behind glass, hung between the notice board and
 * the monitor: a thin black frame and a wide off-white mat, as drawings are
 * framed, with the whole sketch shown uncropped.
 */
export function buildPoster(): Group {
  const group = new Group();
  group.name = 'poster';
  const z = ROOM.backZ + 0.012;
  const frame = plastic('#0e0e11', 0.45);
  const { width, height } = POSTER;
  group.add(
    place(box(width, FRAME, 0.024, frame, { radius: 0.003 }), 0, height / 2 - FRAME / 2, 0),
  );
  group.add(
    place(box(width, FRAME, 0.024, frame, { radius: 0.003 }), 0, -height / 2 + FRAME / 2, 0),
  );
  group.add(
    place(box(FRAME, height, 0.024, frame, { radius: 0.003 }), -width / 2 + FRAME / 2, 0, 0),
  );
  group.add(
    place(box(FRAME, height, 0.024, frame, { radius: 0.003 }), width / 2 - FRAME / 2, 0, 0),
  );

  const mat = makeMesh(
    new PlaneGeometry(width - FRAME, height - FRAME),
    new MeshStandardMaterial({ color: '#e9e6df', roughness: 0.92 }),
    { castShadow: false },
  );
  mat.position.z = -0.006;
  group.add(mat);

  const printHeight = height - 2 * MAT;
  // Paper, not a screen: matte, and a shade under white so the lamp light doesn't burn it out.
  // Its sketch arrives later and is put on it, so it can't be shared.
  const paper = markLive(new MeshStandardMaterial({ color: '#dcdad4', roughness: 0.85 }));
  const print = makeMesh(new PlaneGeometry(printHeight * SKETCH_ASPECT, printHeight), paper, {
    castShadow: false,
  });
  print.position.z = -0.005;
  group.add(print);
  loadSketch(paper);

  const pane = makeMesh(new PlaneGeometry(width - FRAME, height - FRAME), glass('#c9d6e6', 0.06), {
    castShadow: false,
    receiveShadow: false,
  });
  pane.position.z = 0.008;
  group.add(pane);

  group.position.set(POSTER.x, POSTER.y, z);
  // Never quite straight.
  group.rotation.z = -0.012;
  return group;
}
