import './hint.css';

const SVG = 'http://www.w3.org/2000/svg';
/** The note is written slightly uphill, as a hand writes on a wall. */
const TILT = (-4 * Math.PI) / 180;
const COS = Math.cos(TILT);
const SIN = Math.sin(TILT);
/** Clearance from the screen edges; the bottom keeps clear of the room controls. */
const MARGIN = 16;
const MARGIN_BOTTOM = 84;

interface Point {
  x: number;
  y: number;
}

/** Where the note sits relative to the button. */
type Side = 'up-left' | 'up-right' | 'up' | 'left' | 'right' | 'down-left' | 'down-right' | 'above';
// Level with the button beats below it: a note hanging under the button
// near the top of the screen leaves only a stub of an arrow.
const SIDES: Side[] = [
  'up-left',
  'up-right',
  'up',
  'left',
  'right',
  'down-left',
  'down-right',
  'above',
];

function el<K extends keyof SVGElementTagNameMap>(
  name: K,
  attributes: Record<string, string> = {},
) {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

const f1 = (n: number) => n.toFixed(1);
const pt = (p: Point) => `${f1(p.x)} ${f1(p.y)}`;

/** Note space (origin on line two's baseline, tilted) to screen space. */
function toScreen(anchor: Point, local: Point): Point {
  return {
    x: anchor.x + local.x * COS - local.y * SIN,
    y: anchor.y + local.x * SIN + local.y * COS,
  };
}

function toLocal(anchor: Point, screen: Point): Point {
  const dx = screen.x - anchor.x;
  const dy = screen.y - anchor.y;
  return { x: dx * COS + dy * SIN, y: -dx * SIN + dy * COS };
}

/** A hand-drawn loop around a point: a bit more than one turn, never quite round. */
function loopPath(center: Point, radius: number): string {
  const steps = 44;
  const start = -2.3;
  const turn = Math.PI * 2 * 1.12;
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = start + turn * t;
    const r = radius * (1 + 0.1 * Math.sin(t * 5.1 + 0.6) + 0.07 * t);
    const x = center.x + Math.cos(angle) * r * 1.12;
    const y = center.y + Math.sin(angle) * r * 0.92;
    d += `${i === 0 ? 'M' : 'L'}${f1(x)} ${f1(y)} `;
  }
  return d;
}

/**
 * The pencil note pointing at the power button: "Click here to turn on the
 * computer", a curved arrow and a scribbled circle. It is an SVG overlay
 * re-laid out from the button's projected screen position every frame, so it
 * stays pinned as the camera moves and on any screen size. The words go on
 * whichever side of the button has room, the arrow leaves the words from the
 * edge facing the button and lands pointing straight at it, and when the
 * camera leaves no room for the note at all it fades out.
 */
export function createHint(container: HTMLElement) {
  const root = el('svg', { class: 'hint', 'aria-hidden': 'true' });
  const defs = el('defs');
  defs.innerHTML = `
    <filter id="hint-pencil" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="4" result="wobble"/>
      <feDisplacementMap in="SourceGraphic" in2="wobble" scale="3.5" xChannelSelector="R" yChannelSelector="G" result="shaky"/>
      <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="1" seed="9" result="grain"/>
      <feColorMatrix in="grain" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -2.4 1.85" result="grainMask"/>
      <feComposite in="shaky" in2="grainMask" operator="in" result="graphite"/>
      <feGaussianBlur in="shaky" stdDeviation="1.6" result="blur"/>
      <feOffset in="blur" dx="0" dy="1.5" result="dropped"/>
      <feColorMatrix in="dropped" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.55 0" result="shadow"/>
      <feMerge><feMergeNode in="shadow"/><feMergeNode in="graphite"/></feMerge>
    </filter>`;
  root.append(defs);

  const group = el('g', { class: 'hint__ink', filter: 'url(#hint-pencil)' });
  // The words and their underline share one tilted frame, so the line runs
  // with the writing instead of drifting away from it towards the end.
  const note = el('g', { class: 'hint__note' });
  const lineOne = el('text', { class: 'hint__text hint__text--one' });
  lineOne.textContent = 'Click here to';
  const lineTwo = el('text', { class: 'hint__text hint__text--two' });
  lineTwo.textContent = 'turn on the computer';
  const underline = el('path', { class: 'hint__stroke hint__stroke--underline', pathLength: '1' });
  note.append(lineOne, lineTwo, underline);
  const arrow = el('path', { class: 'hint__stroke hint__stroke--arrow', pathLength: '1' });
  const head = el('path', { class: 'hint__stroke hint__stroke--head', pathLength: '1' });
  const loop = el('path', { class: 'hint__stroke hint__stroke--loop', pathLength: '1' });
  group.append(note, arrow, head, loop);
  root.append(group);
  container.append(root);

  let last = { x: NaN, y: NaN, r: NaN, w: 0, h: 0 };
  let side: Side = 'up-left';
  let drawn = false;
  // Caveat may arrive after the first layout; measure again once it has.
  void document.fonts.ready.then(() => (last = { ...last, w: 0 }));

  /** Text widths in px, measured, with estimates until the text renders. */
  function measure(size: number) {
    const one = lineOne.getComputedTextLength() || size * 4.6;
    const two = lineTwo.getComputedTextLength() || size * 8.4;
    return { one, two };
  }

  function layout(button: Point, radius: number): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const size = Math.min(Math.max(width * 0.028, 26), 48);
    root.style.setProperty('--hint-size', `${size}px`);
    root.setAttribute('viewBox', `0 0 ${width} ${height}`);

    const { one, two } = measure(size);
    const indent = size * 0.5;
    const textWidth = Math.max(one, indent + two);
    // The note's footprint in its own frame: line one's ascenders to the
    // underline and descenders below line two.
    const box = {
      left: -size * 0.1,
      top: -size * 1.95,
      right: textWidth + size * 0.1,
      bottom: size * 0.45,
    };
    const boxWidth = box.right - box.left;
    const boxHeight = box.bottom - box.top;
    const loopRadius = Math.max(radius * 2.1, size * 0.62);
    const gapX = Math.max(size * 1.8, loopRadius + size * 0.9);
    const gapY = Math.max(size * 2.1, loopRadius + size * 1.1);
    // Beside the button the arrow runs mostly sideways, so give it more room.
    const gapSide = Math.max(size * 4, loopRadius + size * 2.8);

    /** The anchor (line two's baseline start) that puts the box at `left`, `top`. */
    const anchorAt = (left: number, top: number): Point => ({
      x: left - box.left,
      y: top - box.top,
    });
    function anchorFor(choice: Side): Point {
      const above = button.y - gapY - boxHeight;
      const below = button.y + gapY;
      // Beside the button, slid down off the top edge if need be (the tilt
      // lifts the far corner, hence the allowance).
      const level = Math.max(button.y - boxHeight * 1.05, MARGIN + boxWidth * Math.abs(SIN) + 2);
      switch (choice) {
        case 'up-left':
          return anchorAt(button.x - gapX - boxWidth, above);
        case 'up-right':
          return anchorAt(button.x + gapX, above);
        case 'up':
          return anchorAt(button.x - boxWidth / 2, above - size * 0.6);
        case 'left':
          // Just above the button's line, so the arrow dips down onto it.
          return anchorAt(button.x - gapSide - boxWidth, level);
        case 'right':
          return anchorAt(button.x + gapSide, level);
        case 'down-left':
          return anchorAt(button.x - gapX - boxWidth, below);
        case 'down-right':
          return anchorAt(button.x + gapX, below);
        case 'above': {
          // Last resort: straight above, slid sideways to stay on screen.
          const left = Math.min(
            Math.max(button.x - boxWidth / 2, MARGIN),
            width - MARGIN - boxWidth,
          );
          return anchorAt(left, above - size * 0.6);
        }
      }
    }
    function fits(anchor: Point): boolean {
      const corners = [
        { x: box.left, y: box.top },
        { x: box.right, y: box.top },
        { x: box.left, y: box.bottom },
        { x: box.right, y: box.bottom },
      ].map((corner) => toScreen(anchor, corner));
      return corners.every(
        (c) =>
          c.x >= MARGIN && c.x <= width - MARGIN && c.y >= MARGIN && c.y <= height - MARGIN_BOTTOM,
      );
    }

    // Stay put while the current side still fits, so the note doesn't hop
    // back and forth as the camera drifts across a boundary.
    let anchor = anchorFor(side);
    if (!fits(anchor)) {
      const found = SIDES.find((choice) => fits(anchorFor(choice)));
      root.classList.toggle('is-cramped', !found);
      if (!found) return;
      side = found;
      anchor = anchorFor(side);
    }
    root.classList.remove('is-cramped');

    note.setAttribute('transform', `rotate(${f1((TILT * 180) / Math.PI)} ${pt(anchor)})`);
    lineOne.setAttribute('x', f1(anchor.x));
    lineOne.setAttribute('y', f1(anchor.y - size * 1.1));
    lineTwo.setAttribute('x', f1(anchor.x + indent));
    lineTwo.setAttribute('y', f1(anchor.y));
    // A quick stroke just under the baseline, through the descenders, from a
    // touch before the words to a touch past them, lifting as it goes.
    const a = { x: anchor.x + indent - size * 0.15, y: anchor.y + size * 0.19 };
    const c = { x: anchor.x + indent + two * 0.5, y: anchor.y + size * 0.27 };
    const b = { x: anchor.x + indent + two + size * 0.12, y: anchor.y + size * 0.1 };
    underline.setAttribute('d', `M${pt(a)} Q${pt(c)} ${pt(b)}`);

    // The arrow leaves the note where a line towards the button crosses a
    // margin round the words, so it never cuts through them. The line starts
    // from the end of the words nearer the button, so the arrow comes off
    // the writing rather than out of the middle of the note.
    const pad = size * 0.32;
    const centre = { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
    const target = toLocal(anchor, button);
    const reach = (box.right - box.left) * 0.3;
    const origin = {
      x: Math.min(Math.max(target.x, box.left + reach), box.right - reach),
      y: centre.y,
    };
    const dx = target.x - origin.x;
    const dy = target.y - origin.y;
    const exit = Math.min(
      dx > 0
        ? (box.right + pad - origin.x) / dx
        : dx < 0
          ? (box.left - pad - origin.x) / dx
          : Infinity,
      dy > 0
        ? (box.bottom + pad - origin.y) / dy
        : dy < 0
          ? (box.top - pad - origin.y) / dy
          : Infinity,
    );
    const start = toScreen(anchor, { x: origin.x + dx * exit, y: origin.y + dy * exit });
    const middle = toScreen(anchor, centre);

    // One easy curve, bowed away from the words.
    const stop = loopRadius + size * 0.28;
    const chordX = button.x - start.x;
    const chordY = button.y - start.y;
    const chord = Math.hypot(chordX, chordY) || 1;
    const rough = { x: button.x - (chordX / chord) * stop, y: button.y - (chordY / chord) * stop };
    const span = Math.hypot(rough.x - start.x, rough.y - start.y);
    let nx = -chordY / chord;
    let ny = chordX / chord;
    const mid = { x: (start.x + rough.x) / 2, y: (start.y + rough.y) / 2 };
    if (nx * (mid.x - middle.x) + ny * (mid.y - middle.y) < 0) {
      nx = -nx;
      ny = -ny;
    }
    const bow = Math.min(span * 0.3, size * 2.4);
    const control = { x: mid.x + nx * bow, y: mid.y + ny * bow };
    // End on the line from the control point to the button, so the curve
    // arrives heading straight at it and the head points right at the button.
    const inX = button.x - control.x;
    const inY = button.y - control.y;
    const inLength = Math.hypot(inX, inY) || 1;
    const end = { x: button.x - (inX / inLength) * stop, y: button.y - (inY / inLength) * stop };
    arrow.setAttribute('d', `M${pt(start)} Q${pt(control)} ${pt(end)}`);

    // Two quick, slightly uneven strokes for the head.
    const heading = Math.atan2(inY, inX);
    const wing = Math.min(size * 0.55, Math.max(span * 0.35, size * 0.3));
    const w1 = heading + Math.PI - 0.48;
    const w2 = heading + Math.PI + 0.42;
    head.setAttribute(
      'd',
      `M${f1(end.x + Math.cos(w1) * wing)} ${f1(end.y + Math.sin(w1) * wing)} L${pt(end)} L${f1(end.x + Math.cos(w2) * wing * 0.9)} ${f1(end.y + Math.sin(w2) * wing * 0.9)}`,
    );
    loop.setAttribute('d', loopPath(button, loopRadius));
  }

  return {
    /**
     * `button` is the power button in CSS pixels, `radius` its on-screen
     * radius, or null when it is off-screen.
     */
    update(button: Point | null, radius: number): void {
      if (!button) {
        root.classList.add('is-offscreen');
        return;
      }
      root.classList.remove('is-offscreen');
      const width = window.innerWidth;
      const height = window.innerHeight;
      if (
        Math.abs(button.x - last.x) < 0.4 &&
        Math.abs(button.y - last.y) < 0.4 &&
        Math.abs(radius - last.r) < 0.3 &&
        width === last.w &&
        height === last.h
      ) {
        return;
      }
      last = { x: button.x, y: button.y, r: radius, w: width, h: height };
      layout(button, radius);
    },
    /** Draws the note in, stroke by stroke (first time only). */
    draw(): void {
      if (drawn) return;
      drawn = true;
      root.classList.add('is-drawn');
    },
    /** Fades the note out while the camera is busy elsewhere, and back. */
    setVisible(value: boolean): void {
      root.classList.toggle('is-gone', !value);
    },
    setEmphasis(value: boolean): void {
      root.classList.toggle('is-emphasis', value);
    },
    dispose(): void {
      root.remove();
    },
  };
}

export type Hint = ReturnType<typeof createHint>;
