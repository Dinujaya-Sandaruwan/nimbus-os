import { CylinderGeometry, Group, type Material, MeshStandardMaterial, PlaneGeometry } from 'three';

import { ROOM, WINDOW } from '@/intro/shared/layout';
import { type Daylight, lerp3 } from '@/intro/shared/render/daylight';
import { fadeGrazingLight, glass } from '@/intro/shared/render/materials';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';
import type { Quality } from '@/intro/shared/render/quality';

import { buildWindowReflection } from './windowReflection';

/** Wall face of the window; x grows into the room. */
const WALL = ROOM.minX;
/** Centre of the outer frame's depth, set back in the reveal. */
const X = WALL - WINDOW.depth * 0.55;
const FRAME = 0.05;
const FRAME_FACE = X + 0.035;
const GLASS_X = X + 0.008;
/** Sashes sit a little proud of the frame on the room side. */
const SASH_BACK = X - 0.005;
const SASH_FACE = X + 0.042;
/** How far the glazing beads sink into the members round them. */
const BEAD_SINK = 0.006;

interface Rect {
  z0: number;
  z1: number;
  y0: number;
  y1: number;
}

/**
 * A box spanning `rect` between `x0` and `x1`. Members cast shadows, so the
 * sun through the window throws the frame's bars across the room and the
 * hardware sits in the frame's shade instead of glowing through it.
 */
function slab(rect: Rect, x0: number, x1: number, material: Material, radius = 0, cast = true) {
  const width = rect.z1 - rect.z0;
  const height = rect.y1 - rect.y0;
  return place(
    box(x1 - x0, height, width, material, {
      radius: Math.min(radius, width / 2 - 1e-4, height / 2 - 1e-4),
      castShadow: cast,
    }),
    (x0 + x1) / 2,
    (rect.y0 + rect.y1) / 2,
    (rect.z0 + rect.z1) / 2,
  );
}

/** Four members round `rect`: `side` wide at the sides and top, `bottom` at the foot. */
function ring(rect: Rect, side: number, bottom: number) {
  return [
    { z0: rect.z0, z1: rect.z1, y0: rect.y1 - side, y1: rect.y1 },
    { z0: rect.z0, z1: rect.z1, y0: rect.y0, y1: rect.y0 + bottom },
    { z0: rect.z0, z1: rect.z0 + side, y0: rect.y0 + bottom, y1: rect.y1 - side },
    { z0: rect.z1 - side, z1: rect.z1, y0: rect.y0 + bottom, y1: rect.y1 - side },
  ];
}

function shrink(rect: Rect, side: number, bottom = side): Rect {
  return { z0: rect.z0 + side, z1: rect.z1 - side, y0: rect.y0 + bottom, y1: rect.y1 - side };
}

/**
 * A double-glazed light: the glazing beads round the glass on the room side
 * and, just inside them, the dark spacer bar between the two panes.
 */
function glazing(group: Group, rect: Rect, faceX: number, paint: Material, spacer: Material) {
  const spacerFace = GLASS_X + 0.009;
  // Each bead is solid back to the spacer and sunk into the member round it,
  // past that member's rounded edge. Beads that only sat on the members
  // left hairline slits along every joint and a hollow behind them, and
  // seen at an angle, glimpses of the lit hollow or the sky through those
  // slits sparkled along the edges as broken white dashes.
  for (const member of ring(shrink(rect, -BEAD_SINK), 0.014 + BEAD_SINK, 0.014 + BEAD_SINK))
    group.add(slab(member, spacerFace, faceX + 0.008, paint, 0.002));
  for (const member of ring(shrink(rect, 0.014), 0.006, 0.006))
    group.add(slab(member, GLASS_X - 0.009, spacerFace, spacer, 0, false));
}

/** Tilt-and-turn lever handle on a sash stile, lever hanging down (closed). */
function handle(z: number, y: number, hardware: Material) {
  const group = new Group();
  group.add(place(box(0.01, 0.072, 0.026, hardware, { radius: 0.0048 }), SASH_FACE + 0.005, y, z));
  const pivotY = y + 0.016;
  const neck = makeMesh(
    new CylinderGeometry(0.0062, 0.007, 0.018, 20).rotateZ(Math.PI / 2),
    hardware,
    { castShadow: false },
  );
  neck.position.set(SASH_FACE + 0.019, pivotY, z);
  group.add(neck);
  group.add(
    place(
      box(0.014, 0.118, 0.019, hardware, { radius: 0.0065, segments: 3 }),
      SASH_FACE + 0.031,
      pivotY - 0.048,
      z,
    ),
  );
  return group;
}

/** Barrel hinge on the room side of a sash's hinged edge. */
function hinge(z: number, y: number, hardware: Material) {
  const barrel = makeMesh(new CylinderGeometry(0.0055, 0.0055, 0.065, 16), hardware, {
    castShadow: false,
  });
  barrel.position.set(SASH_FACE - 0.003, y, z);
  return barrel;
}

/**
 * Painted timber window: a fixed outer frame with a mullion and transom,
 * two fixed lights above and two inward-opening casements below, each
 * double glazed behind beads, sealed with a rubber gasket, hung on barrel
 * hinges and closed with a lever handle; a trickle vent sits in the head.
 */
export function buildWindowFrame(quality: Quality): { group: Group; daylight: Daylight } {
  const group = new Group();
  const paint = fadeGrazingLight(new MeshStandardMaterial({ color: '#d9d4ca', roughness: 0.55 }));
  // Warm-edge spacer: matte plastic, not bare aluminium, so the low sun
  // glancing off it doesn't flare.
  const spacer = fadeGrazingLight(
    new MeshStandardMaterial({ color: '#45474c', roughness: 0.85, metalness: 0.1 }),
  );
  const gasket = fadeGrazingLight(new MeshStandardMaterial({ color: '#1a1b1d', roughness: 0.9 }));
  // Satin powder-coated, like real window furniture: polished metal blooms in the sun.
  const hardware = fadeGrazingLight(
    new MeshStandardMaterial({ color: '#dddbd6', roughness: 0.48, metalness: 0.15 }),
  );
  const { z, y, width, height } = WINDOW;
  const outer: Rect = {
    z0: z - width / 2,
    z1: z + width / 2,
    y0: y - height / 2,
    y1: y + height / 2,
  };
  const inner = shrink(outer, FRAME);
  const frameBack = X - 0.035;

  for (const member of ring(outer, FRAME, FRAME))
    group.add(slab(member, frameBack, FRAME_FACE, paint, 0.004));
  const transomY = outer.y0 + height * 0.68;
  const mullion = 0.03;
  group.add(
    slab(
      { z0: z - mullion, z1: z + mullion, y0: inner.y0, y1: inner.y1 },
      frameBack,
      FRAME_FACE,
      paint,
      0.004,
    ),
  );
  for (const side of [-1, 1]) {
    const across = side < 0 ? { z0: inner.z0, z1: z - mullion } : { z0: z + mullion, z1: inner.z1 };
    group.add(
      slab(
        { ...across, y0: transomY - 0.025, y1: transomY + 0.025 },
        frameBack,
        FRAME_FACE,
        paint,
        0.004,
      ),
    );

    // Fixed light above the transom, glazed straight into the frame.
    glazing(group, { ...across, y0: transomY + 0.025, y1: inner.y1 }, FRAME_FACE, paint, spacer);

    // Trickle vent in the head over it: a slim plastic cover with its slot.
    const ventZ = (across.z0 + across.z1) / 2;
    const ventY = outer.y1 - FRAME / 2;
    group.add(
      place(
        box(
          0.012,
          0.017,
          0.3,
          fadeGrazingLight(new MeshStandardMaterial({ color: '#eceae5', roughness: 0.5 })),
          {
            radius: 0.003,
            castShadow: false,
          },
        ),
        FRAME_FACE + 0.006,
        ventY,
        ventZ,
      ),
    );
    group.add(
      place(
        box(0.002, 0.0035, 0.25, gasket, { castShadow: false }),
        FRAME_FACE + 0.0122,
        ventY,
        ventZ,
      ),
    );

    // Opening casement below, lapping the frame by a centimetre all round.
    const opening: Rect = { ...across, y0: inner.y0, y1: transomY - 0.025 };
    const sash: Rect = {
      z0: opening.z0 - 0.01,
      z1: opening.z1 + 0.01,
      y0: opening.y0 - 0.01,
      y1: opening.y1 + 0.01,
    };
    for (const member of ring(sash, 0.055, 0.072))
      group.add(slab(member, SASH_BACK, SASH_FACE, paint, 0.005));
    // The rubber seal shows as a dark hairline between sash and frame.
    for (const member of ring(
      { z0: sash.z0 - 0.003, z1: sash.z1 + 0.003, y0: sash.y0 - 0.003, y1: sash.y1 + 0.003 },
      0.003,
      0.003,
    ))
      group.add(slab(member, FRAME_FACE - 0.002, FRAME_FACE + 0.004, gasket, 0, false));
    glazing(group, shrink(sash, 0.055, 0.072), SASH_FACE, paint, spacer);

    // Handle on the stile by the mullion, hinges on the outer stile.
    const meeting = side < 0 ? sash.z1 - 0.0275 : sash.z0 + 0.0275;
    const midY = (sash.y0 + sash.y1) / 2;
    group.add(handle(meeting, midY, hardware));
    const hinged = side < 0 ? sash.z0 + 0.004 : sash.z1 - 0.004;
    group.add(hinge(hinged, sash.y1 - 0.09, hardware), hinge(hinged, sash.y0 + 0.1, hardware));
  }

  const sheet = glass('#a9b8d6', 0.05);
  const pane = makeMesh(new PlaneGeometry(inner.z1 - inner.z0, inner.y1 - inner.y0), sheet, {
    castShadow: false,
    receiveShadow: false,
  });
  pane.rotation.y = Math.PI / 2;
  pane.position.set(GLASS_X, y, z);
  group.add(pane);
  // The real room mirrored in the glass, a hair in front of it, without
  // the frame itself, whose edges would double up against their reflections.
  const reflection = buildWindowReflection(inner.z1 - inner.z0, inner.y1 - inner.y0, quality, [
    group,
  ]);
  reflection.mesh.rotation.y = Math.PI / 2;
  reflection.mesh.position.set(GLASS_X + 0.001, y, z);
  group.add(reflection.mesh);
  return {
    group,
    // With the street dark behind it, glass turns into a mirror of the lit
    // room; by day the view outside swamps the reflection. The baked stand-in
    // room in the environment map only adds a faint sheen over the real one.
    daylight: (t) => {
      sheet.opacity = lerp3(t, 0.2, 0.11, 0.05);
      sheet.envMapIntensity = lerp3(t, 0.6, 0.8, 1.6);
      reflection.daylight(t);
    },
  };
}
