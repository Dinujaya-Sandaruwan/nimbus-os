import {
  DoubleSide,
  Group,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  Vector3,
} from 'three';

import { CORKBOARD, ROOM } from '@/intro/shared/layout';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';

import { corkMaps } from './cork';
import { buildFairyLights } from './fairyLights';
import { card, cardHeight, cardShadow, pinShadow, pushpin } from './parts';
import { buildPinnedItems } from './pinned';
import { NOTICE_CANVAS, noticeTexture } from './textures';

const PAPER = { width: 0.58, height: 0.757 } as const;
const CORK_Z = ROOM.backZ + 0.028;

/**
 * The cork board with the notice pinned to it: the site's warning, and the
 * way out to the developer's lightweight portfolio.
 */
export function buildNotice() {
  const group = new Group();
  group.name = 'notice';
  const { x, y, width, height } = CORKBOARD;

  // Board in a thin oak frame.
  const cork = corkMaps();
  group.add(
    place(
      box(width, height, 0.012, new MeshStandardMaterial({ ...cork, roughness: 0.95 })),
      x,
      y,
      ROOM.backZ + 0.022,
    ),
  );
  const oak = new MeshStandardMaterial({ color: '#8a6440', roughness: 0.55 });
  const rail = 0.025;
  group.add(
    place(
      box(width + rail * 2, rail, 0.03, oak, { radius: 0.004 }),
      x,
      y + height / 2 + rail / 2,
      ROOM.backZ + 0.015,
    ),
  );
  group.add(
    place(
      box(width + rail * 2, rail, 0.03, oak, { radius: 0.004 }),
      x,
      y - height / 2 - rail / 2,
      ROOM.backZ + 0.015,
    ),
  );
  group.add(
    place(
      box(rail, height, 0.03, oak, { radius: 0.004 }),
      x - width / 2 - rail / 2,
      y,
      ROOM.backZ + 0.015,
    ),
  );
  group.add(
    place(
      box(rail, height, 0.03, oak, { radius: 0.004 }),
      x + width / 2 + rail / 2,
      y,
      ROOM.backZ + 0.015,
    ),
  );

  // The notice itself, slightly emissive so it stays legible in the dark room.
  const notice = noticeTexture();
  const paperMaterial = new MeshStandardMaterial({
    map: notice.texture,
    emissiveMap: notice.texture,
    emissive: '#ffffff',
    emissiveIntensity: 0.1,
    roughness: 0.85,
    side: DoubleSide,
  });
  const paperX = x - width / 2 + PAPER.width / 2 + 0.06;
  const paperY = y + 0.01;
  const shape = { bow: 0.006, curl: 0.005 };
  const paper = card(PAPER.width, PAPER.height, paperMaterial, shape);
  paper.position.set(paperX, paperY, CORK_Z + 0.004);
  paper.rotation.z = -0.012;
  group.add(paper);
  const shadow = cardShadow(PAPER.width, PAPER.height, shape.curl);
  shadow.position.add(paper.position).setZ(CORK_Z + 0.0005);
  shadow.rotation.z = paper.rotation.z;
  group.add(shadow);

  for (const [px, py, color] of [
    [-0.25, 0.355, '#d23a3a'],
    [0.25, 0.355, '#2f6bd8'],
  ] as const) {
    paper.add(place(pushpin(color), px, py, 0.012));
    const spot = pinShadow();
    spot.position.x += px;
    spot.position.y += py;
    spot.position.z = 0.001 + cardHeight(PAPER.width, PAPER.height, px, py, shape);
    paper.add(spot);
  }

  // Invisible target over the handwritten link.
  const pxToMetre = PAPER.width / NOTICE_CANVAS.width;
  const b = notice.link;
  const link = makeMesh(
    new PlaneGeometry(b.width * pxToMetre, b.height * pxToMetre),
    new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }),
    { castShadow: false, receiveShadow: false },
  );
  link.position.set(
    (b.x + b.width / 2) * pxToMetre - PAPER.width / 2,
    PAPER.height / 2 - (b.y + b.height / 2) * pxToMetre,
    0.01,
  );
  paper.add(link);

  // Programmer things pinned up beside the note.
  group.add(buildPinnedItems());

  const fairy = buildFairyLights();
  group.add(fairy.group);

  const paperCenter = new Vector3(paperX, paperY, CORK_Z + 0.004);
  let hovered = false;
  return {
    group,
    linkTargets: [link] as Object3D[],
    paperTargets: [paper] as Object3D[],
    /** Switches the fairy lights on for the evening and night. */
    setDaylight: fairy.daylight,
    /** The whole framed board, centred, for reading on a landscape screen. */
    boardFocus: {
      center: new Vector3(x, y, CORK_Z),
      normal: new Vector3(0, 0, 1),
      width: width + rail * 2,
      height: height + rail * 2,
    },
    /** Just the note, for portrait screens where the whole board would make it too small. */
    focus: { center: paperCenter, normal: new Vector3(0, 0, 1), ...PAPER },
    setLinkHovered(value: boolean): void {
      if (value === hovered) return;
      hovered = value;
      notice.draw(value);
    },
  };
}

export { loadStickerArt } from './stickers';

export type Notice = ReturnType<typeof buildNotice>;
