import {
  CylinderGeometry,
  Group,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
} from 'three';

import { BED, DESK, ROOM } from '@/intro/shared/layout';
import { markLive, metal, plastic } from '@/intro/shared/render/materials';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';
import { textureSettings } from '@/intro/shared/textures/canvas';

import printUrl from './assets/dip-chart.jpg';
import { buildGuitar } from './guitar';
import { buildMonstera, buildPothos } from './plants';
import { buildRug } from './rug';

/** Monstera in a stoneware pot by the window. */
function buildFloorPlant(): Group {
  return place(buildMonstera(), ROOM.minX + 0.35, 0, 1.62);
}

/** Pothos on the desk between the lamp and the monitor, trailing towards the front. */
function buildDeskPlant(): Group {
  return place(buildPothos(), 0.78, DESK.topY, -2.0);
}

/** Flush dome light in the middle of the ceiling, switched off. */
function buildCeilingLight(): Group {
  const group = new Group();
  const x = 0.15;
  const z = 0.3;
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.17, 0.17, 0.02, 40), metal('#d9d7d0', 0.4)),
      x,
      ROOM.ceilingY - 0.01,
      z,
    ),
  );
  const dome = makeMesh(
    new SphereGeometry(0.155, 40, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    new MeshStandardMaterial({ color: '#e8e6e0', roughness: 0.35 }),
    { castShadow: false },
  );
  dome.scale.y = 0.45;
  group.add(place(dome, x, ROOM.ceilingY - 0.02, z));
  return group;
}

/** Paper print, with a faint self-light so it reads in the dim corner without glowing. */
function printMaterial(): MeshStandardMaterial {
  const material = markLive(new MeshStandardMaterial({ color: '#26282a', roughness: 0.75 }));
  new TextureLoader().load(printUrl, (texture: Texture) => {
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = textureSettings.anisotropy;
    material.map = texture;
    material.color.set('#ffffff');
    // The chalkboard is dark and this corner is dim: the chalk has to hold up by itself.
    material.emissiveMap = texture;
    material.emissive.set('#ffffff');
    material.emissiveIntensity = 0.3;
    material.needsUpdate = true;
  });
  return material;
}

/** Framed print on the front wall above the headboard. */
function buildPrint(): Group {
  const group = new Group();
  const x = (BED.minX + BED.maxX) / 2;
  const y = 1.66;
  const wall = ROOM.frontZ;
  group.add(
    place(box(0.74, 0.505, 0.03, plastic('#16161a', 0.5), { radius: 0.004 }), x, y, wall - 0.015),
  );
  const picture = makeMesh(new PlaneGeometry(0.69, 0.455), printMaterial(), { castShadow: false });
  picture.rotation.y = Math.PI;
  group.add(place(picture, x, y, wall - 0.031));
  return group;
}

/** The rest of the room: rug, plants, ceiling light, a print and a guitar. */
/** The room's decor, piece by piece, so the loader can paint between them. */
export function decorParts(): (() => Object3D)[] {
  return [buildRug, buildFloorPlant, buildDeskPlant, buildCeilingLight, buildPrint, placeGuitar];
}

/** The guitar on its stand between the door and the bedside table, turned a little to the room. */
function placeGuitar(): Group {
  return place(buildGuitar(), 0.58, 0, ROOM.frontZ - 0.42, [0, -0.3, 0]);
}
