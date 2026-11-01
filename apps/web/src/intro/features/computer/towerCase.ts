import { DoubleSide, Group, MeshStandardMaterial, PlaneGeometry, ShapeGeometry } from 'three';

import { makeMesh } from '@/intro/shared/render/meshes';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';

import { type Batch } from './batch';
import { filterAlpha, perforationAlpha, psuLabelTexture, shroudSideTexture } from './caseTextures';
import { extrude, knurledHead, plateShape } from './shapes';
import { type TowerMaterials } from './towerMaterials';
import {
  BEZEL,
  BOARD,
  D,
  FRONT_BAND,
  FRONT_FAN,
  GPU,
  GPU_POWER,
  H,
  SHEET,
  SHROUD_FRONT,
  SHROUD_TOP,
  TRAY_X,
  W,
} from './towerSpec';

/** Gap between the front bezel and the body, the seam you can see. */
const SEAM = 0.0018;
/** Front face of the steel body, behind the bezel. */
const BODY_FRONT = D / 2 - BEZEL - SEAM;
const GLASS_T = 0.004;
/** Width of the black frit band printed round the glass. */
const FRIT = 0.021;
/** Top vent under the magnetic filter. */
const VENT = { x: -0.008, z: -0.045, width: 0.176, depth: 0.3 } as const;

/** Rotates a shape drawn in (x, -z) to lie flat, extruded upward. */
const FLAT: [number, number, number] = [-Math.PI / 2, 0, 0];

function badgeTexture() {
  const { canvas, ctx } = createCanvas(256, 48);
  const gradient = ctx.createLinearGradient(0, 0, 256, 0);
  gradient.addColorStop(0, '#8d9198');
  gradient.addColorStop(0.5, '#c3c6cb');
  gradient.addColorStop(1, '#8a8e95');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 48);
  for (let i = 0; i < 48; i += 2) {
    ctx.fillStyle = `rgba(255, 255, 255, ${0.04 + (i % 6) * 0.01})`;
    ctx.fillRect(0, i, 256, 1);
  }
  ctx.fillStyle = '#25272b';
  ctx.font = '700 26px "Inter Variable", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N I M B U S', 128, 26);
  return canvasTexture(canvas);
}

/** Outer steel body: solid side, top with its vent, back, floor and the inner frame. */
function body(batch: Batch, m: TowerMaterials): void {
  const length = BODY_FRONT + D / 2;
  const centreZ = (BODY_FRONT - D / 2) / 2;
  const shell = { castShadow: true };
  // Solid side panel, its edges folded round so they catch a highlight.
  batch.box(
    m.paint,
    SHEET,
    H - SHEET - 0.0006,
    length,
    W / 2 - SHEET / 2,
    (H - SHEET) / 2,
    centreZ,
    {
      radius: 0.0016,
      ...shell,
    },
  );
  // Top panel with the fan vent cut out.
  const top = plateShape(W - GLASS_T, length, 0.003, [
    {
      x: VENT.x - GLASS_T / 2,
      y: -(VENT.z - centreZ),
      width: VENT.width,
      height: VENT.depth,
      radius: 0.006,
    },
  ]);
  batch.add(m.paint, extrude(top, SHEET, 0.0012), GLASS_T / 2, H - SHEET / 2, centreZ, FLAT, shell);
  // A pressed step round the vent, where the filter's magnets sit.
  const lip = plateShape(VENT.width + 0.008, VENT.depth + 0.008, 0.009, [
    { x: 0, y: 0, width: VENT.width, height: VENT.depth, radius: 0.006 },
  ]);
  batch.add(m.edge, extrude(lip, 0.0012), VENT.x, H - SHEET - 0.0006, VENT.z, FLAT);
  // Back, floor and the inside of the front frame.
  batch.box(m.interior, W - 0.004, H - 0.006, SHEET, 0, H / 2, -D / 2 + SHEET / 2, shell);
  batch.box(m.interior, W - 0.004, SHEET, length, 0, SHEET / 2, centreZ, shell);
  const frame = plateShape(W - 0.006, H - 0.01, 0.004, [
    { x: -0.004, y: -0.008, width: W - 0.03, height: H - 0.06, radius: 0.006 },
  ]);
  batch.add(m.interior, extrude(frame, 0.0015), 0, H / 2, BODY_FRONT - 0.001);

  // Glass-side frame rails that the panel rests on (hidden by the frit).
  const railX = -W / 2 + GLASS_T + 0.004;
  batch.box(m.interior, 0.008, 0.012, length, railX, H - 0.006 - SHEET, centreZ);
  batch.box(m.interior, 0.008, 0.012, length, railX, 0.006 + SHEET, centreZ);
  batch.box(m.interior, 0.008, H, 0.014, railX, H / 2, -D / 2 + 0.007 + SHEET);
  batch.box(m.interior, 0.008, H, 0.014, railX, H / 2, BODY_FRONT - 0.008);

  // Front fan bracket, with a round opening per fan.
  const bracketWidth = TRAY_X + W / 2 - SHEET;
  const holes = [0, 1, 2].map((i) => ({
    x: FRONT_FAN.x - (TRAY_X - bracketWidth / 2),
    y: FRONT_FAN.firstY + i * 0.125 - H / 2,
    r: 0.057,
  }));
  const bracket = plateShape(bracketWidth, H - 0.012, 0.002, holes);
  batch.add(
    m.interior,
    extrude(bracket, 0.0012, 0, 40),
    TRAY_X - bracketWidth / 2,
    H / 2,
    FRONT_FAN.z + 0.0134,
  );
}

/** Motherboard tray with rubber grommets for the cables. */
function tray(batch: Batch, m: TowerMaterials): void {
  const back = -D / 2 + SHEET;
  const front = FRONT_FAN.z + 0.013;
  batch.box(
    m.interior,
    0.0012,
    H - SHEET * 2,
    front - back,
    TRAY_X + 0.0006,
    H / 2,
    (front + back) / 2,
  );
  // Grommets: a rubber surround with a slit, set in a pressed opening.
  const grommet = (y: number, z: number, height: number, width: number) => {
    batch.box(m.edge, 0.001, height + 0.006, width + 0.006, TRAY_X - 0.0001, y, z, {
      radius: 0.0005,
    });
    batch.box(m.greyRubber, 0.003, height, width, TRAY_X - 0.0012, y, z, { radius: 0.0014 });
    batch.box(m.rubber, 0.0032, height - 0.006, 0.0016, TRAY_X - 0.0013, y, z);
  };
  const z = BOARD.front + 0.024;
  grommet(0.215, z, 0.06, 0.022);
  grommet(0.345, z, 0.075, 0.022);
  // Above the board, for the CPU power.
  grommet(BOARD.top + 0.018, -0.17, 0.016, 0.05);
}

/**
 * Glass side: tempered glass with a black frit border printed inside and a
 * knurled thumbscrew in each corner.
 */
function glassPanel(batch: Batch, m: TowerMaterials, group: Group): void {
  const length = BODY_FRONT + D / 2 - 0.003;
  const height = H - 0.004;
  const centreZ = (BODY_FRONT - D / 2) / 2;
  const x = -W / 2 + GLASS_T / 2;
  const pane = makeMesh(
    extrude(plateShape(length, height, 0.003), GLASS_T, 0.0008, 16).rotateY(-Math.PI / 2),
    // The faces are see-through; the ground edge round them is solid, so the
    // panel's outline stays crisp instead of shimmering as a sliver of blend.
    [m.glass.material, m.glassEdge],
    { castShadow: false, receiveShadow: false },
  );
  pane.position.set(x, H / 2, centreZ);
  // Drawn after the rest of the room's see-through things: it is outermost.
  pane.renderOrder = 2;
  group.add(pane);

  const band = plateShape(length - 0.002, height - 0.002, 0.003, [
    { x: 0, y: 0, width: length - FRIT * 2, height: height - FRIT * 2, radius: 0.004 },
  ]);
  batch.add(m.frit, new ShapeGeometry(band, 6), x + GLASS_T / 2 + 0.0002, H / 2, centreZ, [
    0,
    -Math.PI / 2,
    0,
  ]);

  const screwX = -W / 2 - 0.0002;
  for (const sz of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const z = centreZ + sz * (length / 2 - FRIT / 2 - 0.0005);
      const y = H / 2 + sy * (height / 2 - FRIT / 2 - 0.0005);
      batch.cylinder(m.greyRubber, 0.0062, 0.0012, 'x', screwX - 0.0006, y, z, { segments: 20 });
      batch.add(m.aluminium, knurledHead(0.0056, 0.0042), screwX - 0.0033, y, z, [
        0,
        0,
        Math.PI / 2,
      ]);
      // Chamfered cap on the head.
      batch.cylinder(m.aluminium, 0.0047, 0.0008, 'x', screwX - 0.0058, y, z, {
        radiusTop: 0.0052,
        segments: 24,
      });
    }
  }
}

/** Front bezel: a plastic frame round a sheet of hex-punched steel. */
function frontBezel(batch: Batch, m: TowerMaterials, group: Group): void {
  const z = D / 2 - BEZEL / 2;
  const sides = 0.0105;
  const top = FRONT_BAND.height;
  const bottom = 0.03;
  const openW = W - sides * 2;
  const openH = H - top - bottom;
  const openY = bottom + openH / 2 - H / 2;
  const frame = plateShape(W, H, 0.005, [
    { x: 0, y: openY, width: openW, height: openH, radius: 0.004 },
  ]);
  batch.add(m.abs, extrude(frame, BEZEL, 0.0016, 14), 0, H / 2, z, undefined, {
    castShadow: true,
  });

  const mesh = new MeshStandardMaterial({
    color: '#1a1b1f',
    roughness: 0.48,
    metalness: 0.55,
    alphaMap: perforationAlpha([openW / 0.0034, openH / 0.0059]),
    transparent: true,
    side: DoubleSide,
  });
  const sheet = makeMesh(new PlaneGeometry(openW + 0.004, openH + 0.004), mesh, {
    castShadow: false,
  });
  sheet.position.set(0, H / 2 + openY, D / 2 - 0.0035);
  group.add(sheet);

  // A thin folded lip round the mesh, inside the frame.
  batch.add(
    m.edge,
    extrude(
      plateShape(openW + 0.001, openH + 0.001, 0.004, [
        { x: 0, y: 0, width: openW - 0.003, height: openH - 0.003, radius: 0.003 },
      ]),
      0.002,
    ),
    0,
    H / 2 + openY,
    D / 2 - 0.0045,
  );

  // Badge on the bottom rail.
  const badge = new MeshStandardMaterial({
    map: badgeTexture(),
    roughness: 0.35,
    metalness: 0.9,
  });
  const plate = makeMesh(new PlaneGeometry(0.036, 0.0068), badge, { castShadow: false });
  plate.position.set(0, bottom / 2, D / 2 + 0.0004);
  group.add(plate);

  // Pull-out tab of the bottom dust filter, under the bezel.
  batch.box(m.abs, 0.05, 0.004, 0.012, 0, 0.003, D / 2 - 0.004, { radius: 0.0015 });
}

/** Magnetic dust filter over the top vent: a thin frame round fine nylon mesh. */
function topFilter(batch: Batch, m: TowerMaterials, group: Group): void {
  const width = VENT.width + 0.014;
  const depth = VENT.depth + 0.014;
  // Flush with the roof: a hairline frame and the mesh just above the steel.
  const y = H + 0.0004;
  const ring = plateShape(width, depth, 0.008, [
    { x: 0, y: 0, width: width - 0.008, height: depth - 0.008, radius: 0.005 },
  ]);
  batch.add(m.abs, extrude(ring, 0.0008, 0.0002), VENT.x, y, VENT.z, FLAT);
  // Finger notch at the back edge, for lifting it off.
  batch.box(m.abs, 0.022, 0.0008, 0.004, VENT.x, y, VENT.z - depth / 2 - 0.0015, {
    radius: 0.0003,
  });
  const mesh = new MeshStandardMaterial({
    color: '#141518',
    roughness: 0.62,
    alphaMap: filterAlpha([(width - 0.01) / 0.0011, (depth - 0.01) / 0.0011]),
    transparent: true,
    side: DoubleSide,
  });
  const sheet = makeMesh(new PlaneGeometry(width - 0.01, depth - 0.01), mesh, {
    castShadow: false,
  });
  sheet.rotation.x = -Math.PI / 2;
  sheet.position.set(VENT.x, y + 0.0003, VENT.z);
  group.add(sheet);
}

/** Four moulded feet, each with a rubber pad, lifting the case off the desk. */
function feet(batch: Batch, m: TowerMaterials): void {
  for (const x of [-W / 2 + 0.034, W / 2 - 0.034]) {
    for (const z of [-D / 2 + 0.05, D / 2 - 0.05]) {
      batch.box(m.abs, 0.042, 0.011, 0.07, x, -0.0055, z, { radius: 0.004, castShadow: true });
      batch.box(m.rubber, 0.034, 0.0042, 0.06, x, -0.0129, z, { radius: 0.0018 });
    }
  }
}

/**
 * Power supply shroud: the steel tunnel along the floor, with cable cut-outs
 * on top, the PSU dimly visible through them and a pressed, vented side.
 */
function shroud(batch: Batch, m: TowerMaterials, group: Group): void {
  const back = -D / 2 + SHEET;
  const length = SHROUD_FRONT - back;
  const centreZ = (SHROUD_FRONT + back) / 2;
  const inner = -W / 2 + GLASS_T + 0.008;
  const width = TRAY_X - inner;
  const centreX = (TRAY_X + inner) / 2;
  // Cut-out for the graphics card's power, and two by the tray for the board's cables.
  const cutouts = [
    {
      x: GPU_POWER.cutout.x - centreX,
      y: -(GPU_POWER.cutout.z - centreZ),
      width: GPU_POWER.cutout.width,
      height: GPU_POWER.cutout.depth,
      radius: 0.005,
    },
    { x: TRAY_X - 0.03 - centreX, y: -(0.109 - centreZ), width: 0.04, height: 0.02, radius: 0.006 },
  ];
  const topPlate = plateShape(width, length, 0.004, cutouts);
  batch.add(
    m.paint,
    extrude(topPlate, 0.0015, 0.0005),
    centreX,
    SHROUD_TOP - 0.00075,
    centreZ,
    FLAT,
  );
  // Rolled edges of the cut-outs.
  for (const cut of cutouts) {
    const lip = plateShape(cut.width + 0.003, cut.height + 0.003, cut.radius + 0.0015, [
      { x: 0, y: 0, width: cut.width, height: cut.height, radius: cut.radius },
    ]);
    batch.add(
      m.edge,
      extrude(lip, 0.0022),
      centreX + cut.x,
      SHROUD_TOP - 0.0011,
      centreZ - cut.y,
      FLAT,
    );
  }
  // Glass-side face, with a window over the power supply, and the front, with
  // a rounded top edge.
  const faceHeight = SHROUD_TOP - SHEET;
  const faceY = (SHROUD_TOP + SHEET) / 2;
  const win = { z0: back + 0.022, z1: back + 0.152, y0: 0.03, y1: 0.09, radius: 0.005 };
  const hole = {
    x: (win.z0 + win.z1) / 2 - centreZ,
    y: (win.y0 + win.y1) / 2 - faceY,
    width: win.z1 - win.z0,
    height: win.y1 - win.y0,
    radius: win.radius,
  };
  // Drawn in (z, y), then turned to stand along the glass.
  batch.add(
    m.paint,
    extrude(plateShape(length, faceHeight, 0.0007, [hole]), 0.0015).rotateY(-Math.PI / 2),
    inner,
    faceY,
    centreZ,
  );
  const lip = plateShape(hole.width + 0.003, hole.height + 0.003, hole.radius + 0.0015, [
    { x: 0, y: 0, width: hole.width, height: hole.height, radius: hole.radius },
  ]);
  batch.add(
    m.edge,
    extrude(lip, 0.0022).rotateY(-Math.PI / 2),
    inner,
    faceY + hole.y,
    centreZ + hole.x,
  );
  batch.box(
    m.paint,
    width,
    SHROUD_TOP - SHEET,
    0.0015,
    centreX,
    (SHROUD_TOP + SHEET) / 2,
    SHROUD_FRONT,
  );
  batch.cylinder(m.paint, 0.003, length, 'z', inner + 0.0022, SHROUD_TOP - 0.003, centreZ, {
    segments: 10,
  });
  const planeLength = length - 0.004;
  const planeHeight = faceHeight - 0.006;
  const planeY = faceY - 0.001;
  const planeBack = centreZ - planeLength / 2;
  const planeBottom = planeY - planeHeight / 2;
  const face = new MeshStandardMaterial({
    map: shroudSideTexture({
      u0: (win.z0 - planeBack) / planeLength,
      u1: (win.z1 - planeBack) / planeLength,
      v0: (win.y0 - planeBottom) / planeHeight,
      v1: (win.y1 - planeBottom) / planeHeight,
    }),
    roughness: 0.6,
    metalness: 0.25,
    alphaTest: 0.5,
  });
  const side = makeMesh(new PlaneGeometry(planeLength, planeHeight), face, {
    castShadow: false,
  });
  side.rotation.y = -Math.PI / 2;
  side.position.set(inner - 0.0009, planeY, centreZ);
  group.add(side);

  // The power supply inside: a black box with its modular sockets, and its
  // spec label facing the window.
  const psuTop = 0.094;
  const psuZ = back + 0.08;
  batch.box(m.abs, 0.15, psuTop - SHEET, 0.16, 0.0, (psuTop + SHEET) / 2, psuZ);
  batch.box(m.rubber, 0.13, 0.002, 0.12, 0.0, psuTop + 0.001, psuZ);
  for (let i = 0; i < 4; i++) {
    batch.box(m.cover, 0.012, 0.022, 0.008, -0.055 + i * 0.016, psuTop - 0.03, back + 0.164);
  }
  const label = makeMesh(
    new PlaneGeometry(0.11, 0.055),
    new MeshStandardMaterial({ map: psuLabelTexture(), roughness: 0.55, metalness: 0 }),
    { castShadow: false },
  );
  label.rotation.y = -Math.PI / 2;
  // Low on the side: the room looks down through the window from desk height.
  label.position.set(-0.0753, 0.034, psuZ);
  group.add(label);
}

/**
 * Expansion slots at the back: the card's bracket over the top three, vented
 * blanks below, and the screw bar holding them.
 */
function slots(batch: Batch, m: TowerMaterials): void {
  const z = -D / 2 + SHEET + 0.0008;
  const pitch = 0.0203;
  const x0 = -0.045;
  const x1 = 0.07;
  const top = GPU.pcbY + 0.006;
  batch.box(m.zinc, x1 - x0, pitch * 3 - 0.002, 0.0012, (x0 + x1) / 2, top - pitch * 1.5, z);
  for (let i = 3; i < 6; i++) {
    const y = top - pitch * (i + 0.5);
    if (y < SHROUD_TOP + 0.01) break;
    batch.box(m.interior, x1 - x0, pitch - 0.003, 0.0012, (x0 + x1) / 2, y, z);
    for (let s = 0; s < 6; s++) {
      batch.box(m.rubber, 0.012, 0.0028, 0.0014, x0 + 0.02 + s * 0.016, y, z + 0.0002);
    }
  }
  batch.box(m.interior, 0.008, pitch * 7, 0.006, x0 - 0.006, top - pitch * 3.5, z + 0.003);
  // Each bracket bends over the bar in a tab held by a thumbscrew: the card's
  // zinc ones on top, the blanks' painted ones below. These are what you see
  // of the slots through the glass.
  for (let i = 0; i < 6; i++) {
    const y = top - pitch * (i + 0.5);
    batch.box(i < 3 ? m.zinc : m.edge, 0.0105, pitch - 0.0035, 0.0009, x0 - 0.0058, y, z + 0.0065, {
      radius: 0.0003,
    });
    batch.add(m.nickel, knurledHead(0.0026, 0.0024), x0 - 0.0058, y, z + 0.0081, [
      Math.PI / 2,
      0,
      0,
    ]);
  }
}

export interface CaseParts {
  /** Meshes that must not be merged: see-through or individually textured. */
  group: Group;
}

/** The case itself: everything that is not a component or the front I/O. */
export function buildCase(batch: Batch, m: TowerMaterials): CaseParts {
  const group = new Group();
  group.name = 'case';
  body(batch, m);
  tray(batch, m);
  glassPanel(batch, m, group);
  frontBezel(batch, m, group);
  topFilter(batch, m, group);
  feet(batch, m);
  shroud(batch, m, group);
  slots(batch, m);
  return { group };
}
