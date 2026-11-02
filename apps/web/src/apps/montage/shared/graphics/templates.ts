/**
 * Title templates for the Essential Graphics panel's Browse tab, as
 * Premiere ships: lower thirds, titles, rolling credits and a crawl. Each
 * is laid out on a 1920×1080 picture and fitted to the sequence it's
 * added to.
 */
import type { LayerSpec } from '../edit/graphics';
import type { ParamValue } from '../model/types';

export interface GraphicTemplate {
  id: string;
  name: string;
  description: string;
  /** How long the graphic lasts, when not the still duration. */
  seconds?: number;
  /** Bottom layer first, on a 1920×1080 picture. */
  layers: readonly LayerSpec[];
}

/** The picture templates are laid out on. */
export const TEMPLATE_SIZE = { width: 1920, height: 1080 } as const;

const DARK = [0.08, 0.09, 0.11];
const ACCENT = [0.96, 0.62, 0.12];
const MUTED = [0.82, 0.84, 0.88];

const CREDITS = [
  'Directed by',
  'Jane Doe',
  '',
  'Produced by',
  'John Smith',
  '',
  'Edited by',
  'Alex Lee',
  '',
  'Music by',
  'Sam Rivera',
  '',
  'Thanks for watching',
].join('\n');

export const TEMPLATES: readonly GraphicTemplate[] = [
  {
    id: 'lower-third',
    name: 'Lower Third',
    description: 'A name and role on a bar at the bottom left',
    layers: [
      {
        type: 'graphic-shape',
        values: { position: [470, 880], width: 740, height: 150, fillColor: DARK, opacity: 85 },
      },
      {
        type: 'graphic-shape',
        values: { position: [106, 880], width: 12, height: 150, fillColor: ACCENT },
      },
      {
        type: 'graphic-text',
        values: { text: 'Jane Doe', position: [140, 850], size: 60, align: 'left' },
      },
      {
        type: 'graphic-text',
        values: {
          text: 'Director of Photography',
          position: [140, 918],
          size: 34,
          weight: '400',
          align: 'left',
          fillColor: MUTED,
        },
      },
    ],
  },
  {
    id: 'lower-third-minimal',
    name: 'Minimal Lower Third',
    description: 'A name over a thin line, with no bar',
    layers: [
      {
        type: 'graphic-shape',
        values: { position: [330, 902], width: 460, height: 4, fillColor: ACCENT },
      },
      {
        type: 'graphic-text',
        values: {
          text: 'Jane Doe',
          position: [100, 860],
          size: 56,
          weight: '600',
          align: 'left',
          shadow: true,
          shadowDistance: 4,
          shadowBlur: 12,
        },
      },
      {
        type: 'graphic-text',
        values: {
          text: 'LOCATION · CITY',
          position: [100, 940],
          size: 28,
          weight: '500',
          tracking: 200,
          align: 'left',
          fillColor: MUTED,
        },
      },
    ],
  },
  {
    id: 'title',
    name: 'Title',
    description: 'A big centred title with a subtitle',
    layers: [
      {
        type: 'graphic-text',
        values: {
          text: 'Title',
          position: [960, 500],
          size: 180,
          weight: '900',
          shadow: true,
          shadowOpacity: 50,
        },
      },
      {
        type: 'graphic-text',
        values: {
          text: 'SUBTITLE',
          position: [960, 650],
          size: 44,
          weight: '400',
          tracking: 300,
          fillColor: MUTED,
        },
      },
    ],
  },
  {
    id: 'chapter',
    name: 'Chapter Card',
    description: 'A chapter number and name on a band across the middle',
    layers: [
      {
        type: 'graphic-shape',
        values: { position: [960, 540], width: 1920, height: 260, fillColor: DARK, opacity: 90 },
      },
      {
        type: 'graphic-text',
        values: {
          text: 'CHAPTER ONE',
          position: [960, 480],
          size: 36,
          weight: '600',
          tracking: 400,
          fillColor: ACCENT,
        },
      },
      {
        type: 'graphic-text',
        values: { text: 'The Beginning', position: [960, 575], size: 96, weight: '700' },
      },
    ],
  },
  {
    id: 'quote',
    name: 'Quote',
    description: 'Italic words on a dark box',
    layers: [
      {
        type: 'graphic-text',
        values: {
          text: '“Say something\nworth quoting.”',
          position: [960, 540],
          size: 72,
          weight: '500',
          italic: true,
          font: 'Georgia, serif',
          background: true,
          backgroundPadding: 48,
          backgroundOpacity: 70,
        },
      },
    ],
  },
  {
    id: 'credits',
    name: 'Rolling Credits',
    description: 'Names that roll up the picture',
    seconds: 12,
    layers: [
      {
        type: 'graphic-text',
        values: { text: CREDITS, size: 56, weight: '500', leading: 16, travel: 'roll' },
      },
    ],
  },
  {
    id: 'crawl',
    name: 'News Crawl',
    description: 'A line that crawls along a bar at the bottom',
    seconds: 10,
    layers: [
      {
        type: 'graphic-shape',
        values: { position: [960, 1010], width: 1920, height: 80, fillColor: DARK, opacity: 85 },
      },
      {
        type: 'graphic-text',
        values: {
          text: 'Breaking: type your headline here, and it crawls along the bottom of the picture',
          position: [960, 1010],
          size: 40,
          weight: '500',
          travel: 'crawl',
        },
      },
    ],
  },
];

/** Settings measured in pixels, which grow and shrink with the picture. */
const SIZES = [
  'width',
  'height',
  'size',
  'radius',
  'leading',
  'strokeWidth',
  'backgroundPadding',
  'shadowDistance',
  'shadowBlur',
];

/**
 * A template's layers for a `size` picture: positions keep their place
 * across it, and sizes follow its height (or width, if that's narrower),
 * so a lower third stays in its corner at any size or shape. A shape as
 * wide as the template is as wide as the picture.
 */
export function templateLayers(
  template: GraphicTemplate,
  size: { width: number; height: number },
): LayerSpec[] {
  const across = size.width / TEMPLATE_SIZE.width;
  const down = size.height / TEMPLATE_SIZE.height;
  const scale = Math.min(across, down);
  const round = (n: number) => Math.round(n * 10) / 10;
  return template.layers.map((layer) => {
    const values: Record<string, ParamValue> = {};
    for (const [key, value] of Object.entries(layer.values ?? {})) {
      if (key === 'position' && Array.isArray(value)) {
        values[key] = [round((value[0] ?? 0) * across), round((value[1] ?? 0) * down)];
      } else if (key === 'width' && value === TEMPLATE_SIZE.width) {
        values[key] = size.width;
      } else if (SIZES.includes(key) && typeof value === 'number') {
        values[key] = round(value * scale);
      } else {
        values[key] = value;
      }
    }
    return { type: layer.type, values };
  });
}
