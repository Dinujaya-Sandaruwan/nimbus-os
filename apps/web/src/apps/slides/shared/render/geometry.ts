/**
 * DrawingML's preset shapes as SVG paths, for the presets a person is likely
 * to meet. Anything else draws as its bounding rectangle but keeps its name
 * and adjustments, so it goes back out to a file as it came in.
 */
import type { CustomPath, Geometry } from '../model/types';

export interface DrawnPath {
  d: string;
  /** A sub-path that's only outlined, as a callout's tail or a can's rim. */
  noFill?: boolean;
  noStroke?: boolean;
  /** For a freeform: the path's own coordinate space. */
  space?: { w: number; h: number };
}

const num = (value: number) => String(Math.round(value * 1000) / 1000);
const poly = (points: readonly (readonly [number, number])[]) =>
  `M${points.map(([x, y]) => `${num(x)} ${num(y)}`).join('L')}Z`;

function ellipse(cx: number, cy: number, rx: number, ry: number): string {
  return `M${num(cx - rx)} ${num(cy)}A${num(rx)} ${num(ry)} 0 1 1 ${num(cx + rx)} ${num(cy)}A${num(rx)} ${num(ry)} 0 1 1 ${num(cx - rx)} ${num(cy)}Z`;
}

function roundRect(x: number, y: number, w: number, h: number, r: number): string {
  const q = Math.min(r, w / 2, h / 2);
  return (
    `M${num(x + q)} ${num(y)}H${num(x + w - q)}A${num(q)} ${num(q)} 0 0 1 ${num(x + w)} ${num(y + q)}` +
    `V${num(y + h - q)}A${num(q)} ${num(q)} 0 0 1 ${num(x + w - q)} ${num(y + h)}` +
    `H${num(x + q)}A${num(q)} ${num(q)} 0 0 1 ${num(x)} ${num(y + h - q)}` +
    `V${num(y + q)}A${num(q)} ${num(q)} 0 0 1 ${num(x + q)} ${num(y)}Z`
  );
}

function star(w: number, h: number, points: number, inner: number): string {
  const out: [number, number][] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? 1 : inner;
    const angle = -Math.PI / 2 + (i * Math.PI) / points;
    out.push([w / 2 + (w / 2) * r * Math.cos(angle), h / 2 + (h / 2) * r * Math.sin(angle)]);
  }
  return poly(out);
}

function regular(w: number, h: number, sides: number, start: number): string {
  const out: [number, number][] = [];
  for (let i = 0; i < sides; i++) {
    const angle = start + (i * 2 * Math.PI) / sides;
    out.push([w / 2 + (w / 2) * Math.cos(angle), h / 2 + (h / 2) * Math.sin(angle)]);
  }
  return poly(out);
}

type Maker = (w: number, h: number, adj: (name: string, fallback: number) => number) => DrawnPath[];
const one = (d: string): DrawnPath[] => [{ d }];
const rect = (w: number, h: number) => one(`M0 0H${num(w)}V${num(h)}H0Z`);

function arrowRight(w: number, h: number, a1: number, a2: number): string {
  const ss = Math.min(w, h);
  const head = Math.min(w, (ss * a2) / 100000);
  const half = (h * a1) / 200000;
  const c = h / 2;
  return poly([
    [0, c - half],
    [w - head, c - half],
    [w - head, 0],
    [w, c],
    [w - head, h],
    [w - head, c + half],
    [0, c + half],
  ]);
}

/** Rotates a right arrow's path into another direction by swapping axes. */
function arrowVertical(w: number, h: number, a1: number, a2: number, up: boolean): string {
  const ss = Math.min(w, h);
  const head = Math.min(h, (ss * a2) / 100000);
  const half = (w * a1) / 200000;
  const c = w / 2;
  const y = (value: number) => (up ? h - value : value);
  return poly([
    [c - half, y(0)],
    [c - half, y(h - head)],
    [0, y(h - head)],
    [c, y(h)],
    [w, y(h - head)],
    [c + half, y(h - head)],
    [c + half, y(0)],
  ]);
}

function callout(w: number, h: number, a1: number, a2: number): string {
  const tipX = w / 2 + (w * a1) / 100000;
  const tipY = h / 2 + (h * a2) / 100000;
  // The tail leaves from whichever side the tip is furthest beyond.
  const dx = (tipX - w / 2) / w;
  const dy = (tipY - h / 2) / h;
  if (Math.abs(dy) >= Math.abs(dx)) {
    const a = dx < 0 ? w * 0.17 : w * 0.58;
    const b = dx < 0 ? w * 0.42 : w * 0.83;
    return dy > 0
      ? poly([
          [0, 0],
          [w, 0],
          [w, h],
          [b, h],
          [tipX, tipY],
          [a, h],
          [0, h],
        ])
      : poly([
          [0, 0],
          [a, 0],
          [tipX, tipY],
          [b, 0],
          [w, 0],
          [w, h],
          [0, h],
        ]);
  }
  const a = dy < 0 ? h * 0.17 : h * 0.58;
  const b = dy < 0 ? h * 0.42 : h * 0.83;
  return dx > 0
    ? poly([
        [0, 0],
        [w, 0],
        [w, a],
        [tipX, tipY],
        [w, b],
        [w, h],
        [0, h],
      ])
    : poly([
        [0, 0],
        [w, 0],
        [w, h],
        [0, h],
        [0, b],
        [tipX, tipY],
        [0, a],
      ]);
}

const PRESETS: Record<string, Maker> = {
  rect,
  flowChartProcess: rect,
  roundRect: (w, h, adj) =>
    one(roundRect(0, 0, w, h, (Math.min(w, h) * adj('adj', 16667)) / 100000)),
  flowChartAlternateProcess: (w, h) => one(roundRect(0, 0, w, h, Math.min(w, h) / 6)),
  flowChartTerminator: (w, h) => one(roundRect(0, 0, w, h, Math.min(w, h) / 2)),
  ellipse: (w, h) => one(ellipse(w / 2, h / 2, w / 2, h / 2)),
  flowChartConnector: (w, h) => one(ellipse(w / 2, h / 2, w / 2, h / 2)),
  triangle: (w, h, adj) =>
    one(
      poly([
        [(w * adj('adj', 50000)) / 100000, 0],
        [w, h],
        [0, h],
      ]),
    ),
  flowChartExtract: (w, h) =>
    one(
      poly([
        [w / 2, 0],
        [w, h],
        [0, h],
      ]),
    ),
  rtTriangle: (w, h) =>
    one(
      poly([
        [0, 0],
        [w, h],
        [0, h],
      ]),
    ),
  diamond: (w, h) =>
    one(
      poly([
        [w / 2, 0],
        [w, h / 2],
        [w / 2, h],
        [0, h / 2],
      ]),
    ),
  flowChartDecision: (w, h) =>
    one(
      poly([
        [w / 2, 0],
        [w, h / 2],
        [w / 2, h],
        [0, h / 2],
      ]),
    ),
  parallelogram: (w, h, adj) => {
    const a = (Math.min(w, h) * adj('adj', 25000)) / 100000;
    return one(
      poly([
        [a, 0],
        [w, 0],
        [w - a, h],
        [0, h],
      ]),
    );
  },
  flowChartInputOutput: (w, h) =>
    one(
      poly([
        [w / 5, 0],
        [w, 0],
        [(w * 4) / 5, h],
        [0, h],
      ]),
    ),
  trapezoid: (w, h, adj) => {
    const a = (Math.min(w, h) * adj('adj', 25000)) / 100000;
    return one(
      poly([
        [a, 0],
        [w - a, 0],
        [w, h],
        [0, h],
      ]),
    );
  },
  pentagon: (w, h) => one(regular(w, h, 5, -Math.PI / 2)),
  hexagon: (w, h, adj) => {
    const a = (Math.min(w, h) * adj('adj', 25000)) / 100000;
    return one(
      poly([
        [0, h / 2],
        [a, 0],
        [w - a, 0],
        [w, h / 2],
        [w - a, h],
        [a, h],
      ]),
    );
  },
  heptagon: (w, h) => one(regular(w, h, 7, -Math.PI / 2)),
  octagon: (w, h, adj) => {
    const a = (Math.min(w, h) * adj('adj', 29289)) / 100000;
    return one(
      poly([
        [a, 0],
        [w - a, 0],
        [w, a],
        [w, h - a],
        [w - a, h],
        [a, h],
        [0, h - a],
        [0, a],
      ]),
    );
  },
  decagon: (w, h) => one(regular(w, h, 10, 0)),
  star4: (w, h) => one(star(w, h, 4, 0.25)),
  star5: (w, h) => one(star(w, h, 5, 0.382)),
  star6: (w, h) => one(star(w, h, 6, 0.577)),
  star8: (w, h) => one(star(w, h, 8, 0.75)),
  rightArrow: (w, h, adj) => one(arrowRight(w, h, adj('adj1', 50000), adj('adj2', 50000))),
  leftArrow: (w, h, adj) => {
    const ss = Math.min(w, h);
    const head = Math.min(w, (ss * adj('adj2', 50000)) / 100000);
    const half = (h * adj('adj1', 50000)) / 200000;
    const c = h / 2;
    return one(
      poly([
        [w, c - half],
        [head, c - half],
        [head, 0],
        [0, c],
        [head, h],
        [head, c + half],
        [w, c + half],
      ]),
    );
  },
  upArrow: (w, h, adj) => one(arrowVertical(w, h, adj('adj1', 50000), adj('adj2', 50000), true)),
  downArrow: (w, h, adj) => one(arrowVertical(w, h, adj('adj1', 50000), adj('adj2', 50000), false)),
  leftRightArrow: (w, h, adj) => {
    const ss = Math.min(w, h);
    const head = Math.min(w / 2, (ss * adj('adj2', 50000)) / 100000);
    const half = (h * adj('adj1', 50000)) / 200000;
    const c = h / 2;
    return one(
      poly([
        [0, c],
        [head, 0],
        [head, c - half],
        [w - head, c - half],
        [w - head, 0],
        [w, c],
        [w - head, h],
        [w - head, c + half],
        [head, c + half],
        [head, h],
      ]),
    );
  },
  upDownArrow: (w, h, adj) => {
    const ss = Math.min(w, h);
    const head = Math.min(h / 2, (ss * adj('adj2', 50000)) / 100000);
    const half = (w * adj('adj1', 50000)) / 200000;
    const c = w / 2;
    return one(
      poly([
        [c, 0],
        [w, head],
        [c + half, head],
        [c + half, h - head],
        [w, h - head],
        [c, h],
        [0, h - head],
        [c - half, h - head],
        [c - half, head],
        [0, head],
      ]),
    );
  },
  chevron: (w, h, adj) => {
    const a = (Math.min(w, h) * adj('adj', 50000)) / 100000;
    return one(
      poly([
        [0, 0],
        [w - a, 0],
        [w, h / 2],
        [w - a, h],
        [0, h],
        [a, h / 2],
      ]),
    );
  },
  homePlate: (w, h, adj) => {
    const a = (Math.min(w, h) * adj('adj', 50000)) / 100000;
    return one(
      poly([
        [0, 0],
        [w - a, 0],
        [w, h / 2],
        [w - a, h],
        [0, h],
      ]),
    );
  },
  plus: (w, h, adj) => {
    const a = (Math.min(w, h) * adj('adj', 25000)) / 100000;
    return one(
      poly([
        [a, 0],
        [w - a, 0],
        [w - a, a],
        [w, a],
        [w, h - a],
        [w - a, h - a],
        [w - a, h],
        [a, h],
        [a, h - a],
        [0, h - a],
        [0, a],
        [a, a],
      ]),
    );
  },
  mathPlus: (w, h) => {
    const a = Math.min(w, h) * 0.235;
    const t = Math.min(w, h) * 0.1;
    const cx = w / 2;
    const cy = h / 2;
    return one(
      poly([
        [cx - t, cy - t - a],
        [cx + t, cy - t - a],
        [cx + t, cy - t],
        [cx + t + a, cy - t],
        [cx + t + a, cy + t],
        [cx + t, cy + t],
        [cx + t, cy + t + a],
        [cx - t, cy + t + a],
        [cx - t, cy + t],
        [cx - t - a, cy + t],
        [cx - t - a, cy - t],
        [cx - t, cy - t],
      ]),
    );
  },
  heart: (w, h) =>
    one(
      `M${num(w / 2)} ${num(h * 0.25)}C${num(w * 0.42)} ${num(-h * 0.03)} 0 ${num(-h * 0.03)} 0 ${num(h * 0.3)}C0 ${num(h * 0.6)} ${num(w * 0.3)} ${num(h * 0.8)} ${num(w / 2)} ${num(h)}C${num(w * 0.7)} ${num(h * 0.8)} ${num(w)} ${num(h * 0.6)} ${num(w)} ${num(h * 0.3)}C${num(w)} ${num(-h * 0.03)} ${num(w * 0.58)} ${num(-h * 0.03)} ${num(w / 2)} ${num(h * 0.25)}Z`,
    ),
  donut: (w, h, adj) => {
    const a = (Math.min(w, h) * adj('adj', 25000)) / 100000;
    return one(
      `${ellipse(w / 2, h / 2, w / 2, h / 2)}${ellipse(w / 2, h / 2, w / 2 - a, h / 2 - a)}`,
    );
  },
  cloud: (w, h) =>
    one(
      `M${num(w * 0.26)} ${num(h * 0.86)}C${num(w * 0.08)} ${num(h * 0.9)} ${num(-w * 0.02)} ${num(h * 0.62)} ${num(w * 0.12)} ${num(h * 0.5)}C${num(w * 0.02)} ${num(h * 0.3)} ${num(w * 0.22)} ${num(h * 0.14)} ${num(w * 0.33)} ${num(h * 0.24)}C${num(w * 0.4)} ${num(h * 0.02)} ${num(w * 0.62)} ${num(h * 0.02)} ${num(w * 0.66)} ${num(h * 0.2)}C${num(w * 0.8)} ${num(h * 0.06)} ${num(w * 0.96)} ${num(h * 0.26)} ${num(w * 0.88)} ${num(h * 0.42)}C${num(w * 1.04)} ${num(h * 0.54)} ${num(w * 0.96)} ${num(h * 0.82)} ${num(w * 0.78)} ${num(h * 0.78)}C${num(w * 0.68)} ${num(h * 1.02)} ${num(w * 0.42)} ${num(h * 1)} ${num(w * 0.26)} ${num(h * 0.86)}Z`,
    ),
  lightningBolt: (w, h) =>
    one(
      poly([
        [w * 0.39, 0],
        [w * 0.62, h * 0.28],
        [w * 0.52, h * 0.33],
        [w * 0.78, h * 0.58],
        [w * 0.69, h * 0.63],
        [w, h],
        [w * 0.47, h * 0.7],
        [w * 0.57, h * 0.65],
        [w * 0.21, h * 0.45],
        [w * 0.33, h * 0.38],
        [0, h * 0.18],
      ]),
    ),
  moon: (w, h) =>
    one(
      `M${num(w)} 0A${num(w)} ${num(h / 2)} 0 0 0 ${num(w)} ${num(h)}A${num(w * 0.5)} ${num(h / 2)} 0 0 1 ${num(w)} 0Z`,
    ),
  sun: (w, h) => {
    const rays: string[] = [];
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const spread = 0.13;
      rays.push(
        poly([
          [w / 2 + (w / 2) * Math.cos(angle), h / 2 + (h / 2) * Math.sin(angle)],
          [
            w / 2 + w * 0.32 * Math.cos(angle - spread),
            h / 2 + h * 0.32 * Math.sin(angle - spread),
          ],
          [
            w / 2 + w * 0.32 * Math.cos(angle + spread),
            h / 2 + h * 0.32 * Math.sin(angle + spread),
          ],
        ]),
      );
    }
    return one(`${ellipse(w / 2, h / 2, w * 0.25, h * 0.25)}${rays.join('')}`);
  },
  can: (w, h, adj) => {
    const a = (Math.min(w, h) * adj('adj', 25000)) / 200000;
    const body = `M0 ${num(a)}A${num(w / 2)} ${num(a)} 0 0 1 ${num(w)} ${num(a)}V${num(h - a)}A${num(w / 2)} ${num(a)} 0 0 1 0 ${num(h - a)}Z`;
    return [
      { d: body },
      { d: `M0 ${num(a)}A${num(w / 2)} ${num(a)} 0 0 0 ${num(w)} ${num(a)}`, noFill: true },
    ];
  },
  cube: (w, h, adj) => {
    const a = (Math.min(w, h) * adj('adj', 25000)) / 100000;
    return [
      {
        d: poly([
          [a, 0],
          [w, 0],
          [w, h - a],
          [w - a, h],
          [0, h],
          [0, a],
        ]),
      },
      {
        d: `M0 ${num(a)}H${num(w - a)}L${num(w)} 0M${num(w - a)} ${num(a)}V${num(h)}`,
        noFill: true,
      },
    ];
  },
  snip1Rect: (w, h, adj) => {
    const a = (Math.min(w, h) * adj('adj', 16667)) / 100000;
    return one(
      poly([
        [0, 0],
        [w - a, 0],
        [w, a],
        [w, h],
        [0, h],
      ]),
    );
  },
  round1Rect: (w, h, adj) => {
    const a = (Math.min(w, h) * adj('adj', 16667)) / 100000;
    return one(`M0 0H${num(w - a)}A${num(a)} ${num(a)} 0 0 1 ${num(w)} ${num(a)}V${num(h)}H0Z`);
  },
  round2SameRect: (w, h, adj) => {
    const a = (Math.min(w, h) * adj('adj1', 16667)) / 100000;
    return one(
      `M${num(a)} 0H${num(w - a)}A${num(a)} ${num(a)} 0 0 1 ${num(w)} ${num(a)}V${num(h)}H0V${num(a)}A${num(a)} ${num(a)} 0 0 1 ${num(a)} 0Z`,
    );
  },
  wedgeRectCallout: (w, h, adj) => one(callout(w, h, adj('adj1', -20833), adj('adj2', 62500))),
  wedgeRoundRectCallout: (w, h, adj) => one(callout(w, h, adj('adj1', -20833), adj('adj2', 62500))),
  wedgeEllipseCallout: (w, h, adj) => {
    const tipX = w / 2 + (w * adj('adj1', -20833)) / 100000;
    const tipY = h / 2 + (h * adj('adj2', 62500)) / 100000;
    const angle = Math.atan2(tipY - h / 2, tipX - w / 2);
    const at = (a: number): [number, number] => [
      w / 2 + (w / 2) * Math.cos(a),
      h / 2 + (h / 2) * Math.sin(a),
    ];
    const [ax, ay] = at(angle - 0.2);
    const [bx, by] = at(angle + 0.2);
    return one(
      `M${num(ax)} ${num(ay)}L${num(tipX)} ${num(tipY)}L${num(bx)} ${num(by)}A${num(w / 2)} ${num(h / 2)} 0 1 1 ${num(ax)} ${num(ay)}Z`,
    );
  },
  flowChartDocument: (w, h) =>
    one(
      `M0 0H${num(w)}V${num(h * 0.83)}C${num(w * 0.75)} ${num(h * 0.7)} ${num(w * 0.5)} ${num(h * 1.05)} 0 ${num(h * 0.9)}Z`,
    ),
  flowChartPredefinedProcess: (w, h) => [
    { d: `M0 0H${num(w)}V${num(h)}H0Z` },
    { d: `M${num(w / 8)} 0V${num(h)}M${num((w * 7) / 8)} 0V${num(h)}`, noFill: true },
  ],
  bracketPair: (w, h, adj) => {
    const a = (Math.min(w, h) * adj('adj', 16667)) / 100000;
    return [
      {
        d: `M${num(a)} ${num(h)}A${num(a)} ${num(a)} 0 0 1 0 ${num(h - a)}V${num(a)}A${num(a)} ${num(a)} 0 0 1 ${num(a)} 0M${num(w - a)} 0A${num(a)} ${num(a)} 0 0 1 ${num(w)} ${num(a)}V${num(h - a)}A${num(a)} ${num(a)} 0 0 1 ${num(w - a)} ${num(h)}`,
        noFill: true,
      },
    ];
  },
  frame: (w, h, adj) => {
    const a = (Math.min(w, h) * adj('adj1', 12500)) / 100000;
    return one(
      `M0 0H${num(w)}V${num(h)}H0ZM${num(a)} ${num(a)}V${num(h - a)}H${num(w - a)}V${num(a)}Z`,
    );
  },
  line: (w, h) => [{ d: `M0 0L${num(w)} ${num(h)}`, noFill: true }],
  straightConnector1: (w, h) => [{ d: `M0 0L${num(w)} ${num(h)}`, noFill: true }],
  bentConnector3: (w, h, adj) => {
    const mid = (w * adj('adj1', 50000)) / 100000;
    return [{ d: `M0 0H${num(mid)}V${num(h)}H${num(w)}`, noFill: true }];
  },
  bentConnector2: (w, h) => [{ d: `M0 0H${num(w)}V${num(h)}`, noFill: true }],
  curvedConnector3: (w, h) => [
    { d: `M0 0C${num(w / 2)} 0 ${num(w / 2)} ${num(h)} ${num(w)} ${num(h)}`, noFill: true },
  ],
};

export const isLineGeometry = (prst: string): boolean =>
  prst === 'line' || /Connector\d?$/.test(prst);

export const knownPreset = (prst: string): boolean => prst in PRESETS;

export function geometryPaths(geom: Geometry, w: number, h: number): DrawnPath[] {
  if (geom.paths?.length) return geom.paths.map(customPath);
  const maker = PRESETS[geom.prst] ?? rect;
  return maker(w, h, (name, fallback) => geom.adj?.[name] ?? fallback);
}

function customPath(path: CustomPath): DrawnPath {
  return {
    d: path.d,
    space: { w: path.w, h: path.h },
    ...(path.fill === 'none' ? { noFill: true } : {}),
    ...(path.stroke === false ? { noStroke: true } : {}),
  };
}

/** Where text goes inside a shape, as fractions of its size off each side. */
export function textRect(prst: string): { l: number; t: number; r: number; b: number } {
  switch (prst) {
    case 'ellipse':
    case 'flowChartConnector':
    case 'wedgeEllipseCallout':
      return { l: 0.146, t: 0.146, r: 0.146, b: 0.146 };
    case 'triangle':
      return { l: 0.25, t: 0.5, r: 0.25, b: 0 };
    case 'diamond':
    case 'flowChartDecision':
      return { l: 0.25, t: 0.25, r: 0.25, b: 0.25 };
    case 'star5':
    case 'star6':
    case 'star4':
      return { l: 0.25, t: 0.3, r: 0.25, b: 0.2 };
    case 'rightArrow':
      return { l: 0, t: 0.25, r: 0.2, b: 0.25 };
    case 'leftArrow':
      return { l: 0.2, t: 0.25, r: 0, b: 0.25 };
    case 'chevron':
    case 'hexagon':
      return { l: 0.2, t: 0, r: 0.2, b: 0 };
    case 'homePlate':
      return { l: 0, t: 0, r: 0.2, b: 0 };
    default:
      return { l: 0, t: 0, r: 0, b: 0 };
  }
}
