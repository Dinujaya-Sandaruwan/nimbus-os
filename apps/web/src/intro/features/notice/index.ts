import {
  CylinderGeometry,
  DoubleSide,
  Group,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  SphereGeometry,
  Vector3,
} from 'three';

import { CORKBOARD, ROOM } from '@/intro/shared/layout';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';
import { type NoteColor, stickyNoteTexture } from '@/intro/shared/textures/stickyNote';

import { buildFairyLights } from './fairyLights';
import { corkMaps, NOTICE_BUTTON, NOTICE_CANVAS, noticeTexture, polaroidTexture } from './textures';

const PAPER = { width: 0.58, height: 0.757 } as const;
const CORK_Z = ROOM.backZ + 0.028;

function pushpin(color: string) {
  const pin = new Group();
  const plastic = new MeshStandardMaterial({ color, roughness: 0.25 });
  pin.add(makeMesh(new SphereGeometry(0.0085, 16, 12), plastic));
  const neck = makeMesh(
    new CylinderGeometry(0.004, 0.006, 0.012, 12).rotateX(Math.PI / 2),
    plastic,
  );
  neck.position.z = -0.008;
  pin.add(neck);
  return pin;
}

/** A flat card with a slight bow so light rakes across it. */
function card(width: number, height: number, material: MeshStandardMaterial, bow = 0.004) {
  const geometry = new PlaneGeometry(width, height, 6, 6);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i) / width;
    const v = position.getY(i) / height;
    position.setZ(i, (1 - 4 * u * u) * bow * 0.5 + Math.max(0, -v) * bow);
  }
  geometry.computeVertexNormals();
  return makeMesh(geometry, material, { castShadow: false });
}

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
  const paper = card(PAPER.width, PAPER.height, paperMaterial, 0.006);
  paper.position.set(paperX, paperY, CORK_Z + 0.004);
  paper.rotation.z = -0.012;
  group.add(paper);

  for (const [px, py, color] of [
    [-0.25, 0.355, '#d23a3a'],
    [0.25, 0.355, '#2f6bd8'],
  ] as const) {
    group.add(place(pushpin(color), paperX + px, paperY + py, CORK_Z + 0.016));
  }

  // Invisible target over the printed button.
  const pxToMetre = PAPER.width / NOTICE_CANVAS.width;
  const b = NOTICE_BUTTON;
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

  // Polaroids and sticky notes on the right half of the board.
  const right = x + width / 2;
  const photos: [Parameters<typeof polaroidTexture>, number, number, number, string][] = [
    [['mountains', 'first boot ✦'], right - 0.15, y + 0.2, 0.07, '#e0b400'],
    [['terminal', 'it works??'], right - 0.33, y - 0.12, -0.09, '#2da44e'],
  ];
  for (const [args, px, py, tilt, pinColor] of photos) {
    const photo = card(
      0.15,
      0.18,
      new MeshStandardMaterial({
        map: polaroidTexture(...args),
        roughness: 0.45,
        side: DoubleSide,
      }),
      0.003,
    );
    photo.position.set(px, py, CORK_Z + 0.003);
    photo.rotation.z = tilt;
    group.add(photo, place(pushpin(pinColor), px, py + 0.072, CORK_Z + 0.014));
  }
  const notes: [string[], NoteColor, number, number, number][] = [
    [['sleep is', 'a bug'], 'green', right - 0.12, y - 0.24, 0.12],
    [['ship', 'v1.0 !!'], 'blue', right - 0.1, y + 0.0, -0.06],
  ];
  notes.forEach(([lines, color, px, py, tilt], index) => {
    const note = card(
      0.075,
      0.075,
      new MeshStandardMaterial({
        map: stickyNoteTexture(lines, color, 40 + index),
        roughness: 0.85,
        side: DoubleSide,
      }),
      0.01,
    );
    note.position.set(px, py, CORK_Z + 0.004 + index * 0.001);
    note.rotation.z = tilt;
    group.add(note);
  });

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
    /** Where the camera looks when the reader wants to read the notice. */
    focus: { center: paperCenter, normal: new Vector3(0, 0, 1), ...PAPER },
    setLinkHovered(value: boolean): void {
      if (value === hovered) return;
      hovered = value;
      notice.draw(value);
    },
  };
}

export type Notice = ReturnType<typeof buildNotice>;
