/**
 * Ready-made documents for the start page, built from ordinary layers so
 * everything in them can be edited. `scale` draws a small copy for the tile.
 */
import type { RGB } from '../engine/color';
import {
  createDocument,
  createFillLayer,
  createTextLayer,
  insertAbove,
  type Doc,
  type ShapeSpec,
  type TextSpec,
} from '../engine/document';
import type { Rect } from '../engine/pixels';
import { defaultShape } from '../engine/shapes';
import { renderText } from '../io/text';
import { withShape } from '../tools/shape';

const SANS = 'Inter, system-ui, sans-serif';
const SERIF = 'Georgia, serif';
const POSTER = 'Impact, Haettenschweiler, sans-serif';

const rgb = (hex: number): RGB => ({ r: hex >> 16, g: (hex >> 8) & 255, b: hex & 255 });

interface TextPart {
  text: string;
  /** Pixels, at full size. */
  size: number;
  x: number;
  y: number;
  color: number;
  font?: string;
  weight?: number;
  italic?: boolean;
  align?: TextSpec['align'];
  lineHeight?: number;
  tracking?: number;
  /** Wraps within this width. */
  box?: number;
}

/** Puts layers on a document, with sizes given at full scale. */
class Page {
  doc: Doc;
  constructor(
    width: number,
    height: number,
    readonly scale: number,
    resolution: number,
  ) {
    const base = createDocument(
      Math.max(1, Math.round(width * scale)),
      Math.max(1, Math.round(height * scale)),
      { background: null, resolution },
    );
    this.doc = { ...base, layers: [], activeId: null };
  }

  private add(layer: Doc['layers'][number]): void {
    this.doc = {
      ...this.doc,
      layers: insertAbove(this.doc.layers, layer, this.doc.activeId),
      activeId: layer.id,
    };
  }

  color(hex: number): this {
    this.add({ ...createFillLayer({ type: 'color', color: rgb(hex) }), name: 'Background' });
    return this;
  }

  gradient(from: number, to: number, angle: number): this {
    const layer = createFillLayer({
      type: 'gradient',
      stops: [
        { offset: 0, color: rgb(from), alpha: 1 },
        { offset: 1, color: rgb(to), alpha: 1 },
      ],
      shape: 'linear',
      angle,
      scale: 1,
      reverse: false,
    });
    this.add({ ...layer, name: 'Background' });
    return this;
  }

  shape(type: ShapeSpec['type'], box: Rect, fill: number, options: Partial<ShapeSpec> = {}): this {
    const { scale } = this;
    this.doc = withShape(this.doc, {
      ...defaultShape(type, {
        x: box.x * scale,
        y: box.y * scale,
        width: box.width * scale,
        height: box.height * scale,
      }),
      fill: rgb(fill),
      stroke: null,
      strokeWidth: 0,
      ...options,
      radius: (options.radius ?? 0) * scale,
    });
    return this;
  }

  text(part: TextPart): this {
    const { scale, doc } = this;
    const spec: TextSpec = {
      text: part.text,
      font: part.font ?? SANS,
      size: (part.size * scale * 72) / doc.resolution,
      weight: part.weight ?? 400,
      italic: part.italic ?? false,
      underline: false,
      color: rgb(part.color),
      align: part.align ?? 'left',
      lineHeight: part.lineHeight ?? 1.15,
      tracking: part.tracking ?? 0,
      x: part.x * scale,
      y: part.y * scale,
      boxWidth: part.box ? part.box * scale : null,
      antialias: true,
    };
    const { pixels, x, y } = renderText(spec, doc.resolution);
    this.add(createTextLayer(spec, pixels, x, y));
    return this;
  }
}

export interface Template {
  id: string;
  name: string;
  width: number;
  height: number;
  build: (scale: number) => Doc;
}

export const TEMPLATES: Template[] = [
  {
    id: 'poster',
    name: 'Event Poster',
    width: 1800,
    height: 2400,
    build: (scale) =>
      new Page(1800, 2400, scale, 150)
        .gradient(0x16123f, 0x5b2a86, 90)
        .shape('ellipse', { x: 860, y: -260, width: 1240, height: 1240 }, 0xff7a3d)
        .text({
          text: 'SUMMER\nNIGHTS',
          size: 400,
          x: 120,
          y: 1000,
          color: 0xffffff,
          font: POSTER,
          lineHeight: 1.02,
        })
        .text({
          text: 'Live music, food and friends',
          size: 72,
          x: 124,
          y: 1880,
          color: 0xffd7c2,
          weight: 500,
        })
        .shape('rectangle', { x: 124, y: 2020, width: 1552, height: 6 }, 0xff7a3d)
        .text({
          text: 'Saturday 14 June, 7 PM',
          size: 72,
          x: 124,
          y: 2080,
          color: 0xffffff,
          weight: 700,
        })
        .text({ text: 'Riverside Park', size: 72, x: 124, y: 2180, color: 0xffffff }).doc,
  },
  {
    id: 'quote',
    name: 'Quote Post',
    width: 1080,
    height: 1080,
    build: (scale) =>
      new Page(1080, 1080, scale, 72)
        .color(0xf6efe3)
        .shape('rectangle', { x: 60, y: 60, width: 960, height: 960 }, 0xf6efe3, {
          stroke: rgb(0x2d4a3e),
          strokeWidth: 4 * scale,
        })
        .text({
          text: 'Make it simple,\nbut make it\nsignificant.',
          size: 96,
          x: 540,
          y: 300,
          color: 0x2d4a3e,
          font: SERIF,
          italic: true,
          align: 'center',
          lineHeight: 1.25,
        })
        .shape('rectangle', { x: 490, y: 720, width: 100, height: 5 }, 0xc8693c)
        .text({
          text: 'YOUR NAME',
          size: 32,
          x: 540,
          y: 760,
          color: 0x2d4a3e,
          weight: 600,
          align: 'center',
          tracking: 160,
        }).doc,
  },
  {
    id: 'sale',
    name: 'Sale Banner',
    width: 1920,
    height: 1080,
    build: (scale) =>
      new Page(1920, 1080, scale, 72)
        .gradient(0xe5243b, 0xff8a2b, 0)
        .shape('star', { x: 1160, y: 120, width: 840, height: 840 }, 0xffd23f, {
          sides: 14,
          inset: 0.78,
        })
        .text({
          text: '50%\nOFF',
          size: 210,
          x: 1580,
          y: 300,
          color: 0xb3142a,
          font: POSTER,
          align: 'center',
          lineHeight: 1,
        })
        .text({ text: 'BIG SALE', size: 300, x: 110, y: 230, color: 0xffffff, font: POSTER })
        .text({
          text: 'This weekend only, in store and online',
          size: 50,
          x: 116,
          y: 590,
          color: 0xffffff,
          weight: 500,
        })
        .shape('rectangle', { x: 116, y: 700, width: 380, height: 110 }, 0xffffff, { radius: 55 })
        .text({
          text: 'Shop now',
          size: 50,
          x: 306,
          y: 724,
          color: 0xe5243b,
          weight: 700,
          align: 'center',
        }).doc,
  },
  {
    id: 'story',
    name: 'Story',
    width: 1080,
    height: 1920,
    build: (scale) =>
      new Page(1080, 1920, scale, 72)
        .gradient(0x0f766e, 0x34d399, 90)
        .shape('ellipse', { x: -200, y: -160, width: 760, height: 760 }, 0x14b8a6)
        .shape('ellipse', { x: 640, y: 1460, width: 640, height: 640 }, 0xa7f3d0)
        .text({
          text: 'NEW\nTHIS\nWEEK',
          size: 240,
          x: 90,
          y: 620,
          color: 0xffffff,
          font: POSTER,
          lineHeight: 1.04,
        })
        .text({
          text: 'Swipe up to see what we made',
          size: 52,
          x: 96,
          y: 1420,
          color: 0xecfdf5,
          weight: 500,
          box: 560,
        }).doc,
  },
  {
    id: 'thumbnail',
    name: 'Video Thumbnail',
    width: 1280,
    height: 720,
    build: (scale) =>
      new Page(1280, 720, scale, 72)
        .color(0x111318)
        .shape('rectangle', { x: 0, y: 0, width: 28, height: 720 }, 0xfacc15)
        .shape('ellipse', { x: 800, y: 140, width: 420, height: 420 }, 0xfacc15)
        .shape('polygon', { x: 925, y: 262, width: 180, height: 180 }, 0x111318, {
          sides: 3,
          rotation: 90,
        })
        .text({
          text: 'HOW I\nMADE IT',
          size: 170,
          x: 80,
          y: 150,
          color: 0xffffff,
          font: POSTER,
          lineHeight: 1.05,
        })
        .text({ text: 'Part 1', size: 54, x: 84, y: 540, color: 0xfacc15, weight: 700 }).doc,
  },
  {
    id: 'flyer',
    name: 'A4 Flyer',
    width: 1240,
    height: 1754,
    build: (scale) =>
      new Page(1240, 1754, scale, 150)
        .color(0xffffff)
        .shape('rectangle', { x: 0, y: 0, width: 1240, height: 620 }, 0x1d4ed8)
        .text({
          text: 'Open Day',
          size: 170,
          x: 90,
          y: 190,
          color: 0xffffff,
          weight: 800,
        })
        .text({
          text: 'Come and see what we do',
          size: 56,
          x: 96,
          y: 410,
          color: 0xdbeafe,
        })
        .text({
          text: 'When',
          size: 40,
          x: 96,
          y: 730,
          color: 0x1d4ed8,
          weight: 700,
        })
        .text({ text: 'Friday 20 June, 10 AM to 4 PM', size: 56, x: 96, y: 790, color: 0x111827 })
        .text({
          text: 'Where',
          size: 40,
          x: 96,
          y: 930,
          color: 0x1d4ed8,
          weight: 700,
        })
        .text({ text: '12 Market Street', size: 56, x: 96, y: 990, color: 0x111827 })
        .text({
          text: 'Everyone is welcome. Tours run every hour and there is no need to book. Bring a friend.',
          size: 44,
          x: 96,
          y: 1160,
          color: 0x4b5563,
          lineHeight: 1.4,
          box: 1040,
        }).doc,
  },
];
