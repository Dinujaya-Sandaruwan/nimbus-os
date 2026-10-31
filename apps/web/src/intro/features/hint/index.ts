import './hint.css';

const SVG = 'http://www.w3.org/2000/svg';

interface Point {
  x: number;
  y: number;
}

function el<K extends keyof SVGElementTagNameMap>(
  name: K,
  attributes: Record<string, string> = {},
) {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

const f1 = (n: number) => n.toFixed(1);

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
 * stays pinned as the camera sways and on any screen size.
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
  const lineOne = el('text', { class: 'hint__text hint__text--one' });
  lineOne.textContent = 'Click here to';
  const lineTwo = el('text', { class: 'hint__text hint__text--two' });
  lineTwo.textContent = 'turn on the computer';
  const underline = el('path', { class: 'hint__stroke hint__stroke--underline', pathLength: '1' });
  const arrow = el('path', { class: 'hint__stroke hint__stroke--arrow', pathLength: '1' });
  const head = el('path', { class: 'hint__stroke hint__stroke--head', pathLength: '1' });
  const loop = el('path', { class: 'hint__stroke hint__stroke--loop', pathLength: '1' });
  group.append(lineOne, lineTwo, underline, arrow, head, loop);
  root.append(group);
  container.append(root);

  let last = { x: NaN, y: NaN, r: NaN, w: 0, h: 0 };
  let drawn = false;

  function layout(button: Point, radius: number): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const size = Math.min(Math.max(width * 0.028, 26), 48);
    root.style.setProperty('--hint-size', `${size}px`);
    root.setAttribute('viewBox', `0 0 ${width} ${height}`);

    const textWidth = size * 8.4;
    const textHeight = size * 2.2;
    const gap = size * 2.6;
    // Prefer up and to the left of the button; on narrow screens go straight up.
    let right = button.x - gap;
    let bottom = button.y - gap * 1.05;
    if (right - textWidth < 16) {
      right = Math.min(button.x + textWidth * 0.35, width - 16);
      bottom = button.y - gap * 1.6;
    }
    right = Math.min(Math.max(right, textWidth + 16), width - 16);
    bottom = Math.min(Math.max(bottom, textHeight + 16), height - 16);
    const left = right - textWidth;

    lineOne.setAttribute('x', f1(left));
    lineOne.setAttribute('y', f1(bottom - size * 1.1));
    lineTwo.setAttribute('x', f1(left + size * 0.5));
    lineTwo.setAttribute('y', f1(bottom));
    underline.setAttribute(
      'd',
      `M${f1(left + size * 0.55)} ${f1(bottom + size * 0.28)} Q${f1(left + textWidth * 0.5)} ${f1(bottom + size * 0.42)} ${f1(right - size * 0.1)} ${f1(bottom + size * 0.18)}`,
    );

    // Arrow from the end of the text, bowing up, stopping short of the loop.
    const start = { x: right + size * 0.25, y: bottom - size * 0.55 };
    const loopRadius = Math.max(radius * 2.1, size * 0.62);
    const dx = button.x - start.x;
    const dy = button.y - start.y;
    const length = Math.hypot(dx, dy) || 1;
    const end = {
      x: button.x - (dx / length) * (loopRadius + size * 0.3),
      y: button.y - (dy / length) * (loopRadius + size * 0.3),
    };
    // Bend towards the upper side of the chord.
    let nx = -dy / length;
    let ny = dx / length;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    const bow = Math.min(length * 0.32, size * 3);
    const control = {
      x: (start.x + end.x) / 2 + nx * bow,
      y: (start.y + end.y) / 2 + ny * bow,
    };
    arrow.setAttribute(
      'd',
      `M${f1(start.x)} ${f1(start.y)} Q${f1(control.x)} ${f1(control.y)} ${f1(end.x)} ${f1(end.y)}`,
    );

    const tx = end.x - control.x;
    const ty = end.y - control.y;
    const tangent = Math.atan2(ty, tx);
    const wing = size * 0.62;
    const a1 = tangent + Math.PI - 0.5;
    const a2 = tangent + Math.PI + 0.42;
    head.setAttribute(
      'd',
      `M${f1(end.x + Math.cos(a1) * wing)} ${f1(end.y + Math.sin(a1) * wing)} L${f1(end.x)} ${f1(end.y)} L${f1(end.x + Math.cos(a2) * wing * 0.9)} ${f1(end.y + Math.sin(a2) * wing * 0.9)}`,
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
