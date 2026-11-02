/**
 * One slide, laid out in points. The panel's thumbnails, the editing canvas,
 * the slide show and PDF export all draw through this, so a slide looks the
 * same wherever it's seen.
 */
import { memo, useId, type CSSProperties, type ReactNode } from 'react';

import {
  isLayout,
  isMaster,
  isSlide,
  layoutOf,
  masterOf,
  placeholderChain,
} from '../model/resolve';
import type {
  ArrowEnd,
  Deck,
  Dash,
  Fill,
  LineStyle,
  Master,
  PictureElement,
  ShapeElement,
  SlideElement,
  Surface,
  TableCell,
} from '../model/types';

import { ChartView } from './chart';
import { fillCss, svgPaint } from './fill';
import { geometryPaths, isLineGeometry } from './geometry';
import { mediaUrl } from './media';
import { colorHex, TextView } from './text';
import styles from './slide.module.css';
import { TableView } from './table';

export interface SlideViewOptions {
  /** Draws "Click to add" in empty placeholders. */
  editing?: boolean;
  /** A slide's number, for number fields. */
  number?: number;
  /** Text editor for the element being edited, drawn in place of its text. */
  textSlot?: (element: ShapeElement) => ReactNode | undefined;
  cellSlot?: (
    element: SlideElement,
    row: number,
    col: number,
    cell: TableCell,
  ) => ReactNode | undefined;
  isCellSelected?: (element: SlideElement, row: number, col: number) => boolean;
  /** Extra class and style per element, for animations in a show. */
  decorate?: (element: SlideElement) => { className?: string; style?: CSSProperties } | undefined;
}

interface Props extends SlideViewOptions {
  deck: Deck;
  surface: Surface;
  className?: string;
}

const DASHES: Record<Dash, (width: number) => string | undefined> = {
  solid: () => undefined,
  dot: (w) => `${w} ${w * 2}`,
  sysDot: (w) => `${w} ${w}`,
  dash: (w) => `${w * 4} ${w * 3}`,
  sysDash: (w) => `${w * 3} ${w}`,
  lgDash: (w) => `${w * 8} ${w * 3}`,
  dashDot: (w) => `${w * 4} ${w * 3} ${w} ${w * 3}`,
};

function ArrowMarker({
  id,
  end,
  color,
  start,
}: {
  id: string;
  end: ArrowEnd;
  color: string;
  start?: boolean;
}) {
  const orient = start ? 'auto-start-reverse' : 'auto';
  const common = {
    id,
    viewBox: '0 0 10 10',
    refX: end === 'oval' || end === 'diamond' ? 5 : 9,
    refY: 5,
    markerWidth: end === 'oval' ? 3 : 4,
    markerHeight: end === 'oval' ? 3 : 4,
    orient,
  };
  if (end === 'oval')
    return (
      <marker {...common}>
        <circle cx={5} cy={5} r={5} fill={color} />
      </marker>
    );
  if (end === 'diamond')
    return (
      <marker {...common}>
        <path d="M5 0L10 5L5 10L0 5Z" fill={color} />
      </marker>
    );
  if (end === 'arrow')
    return (
      <marker {...common}>
        <path d="M1 1L9 5L1 9" fill="none" stroke={color} strokeWidth={1.8} />
      </marker>
    );
  if (end === 'stealth')
    return (
      <marker {...common}>
        <path d="M0 0L10 5L0 10L3 5Z" fill={color} />
      </marker>
    );
  return (
    <marker {...common}>
      <path d="M0 0L10 5L0 10Z" fill={color} />
    </marker>
  );
}

function shadowCss(element: { shadow?: ShapeElement['shadow'] }, master: Master): CSSProperties {
  const { shadow } = element;
  if (!shadow) return {};
  const angle = (shadow.dir * Math.PI) / 180;
  const hex = colorHex(shadow.color, master);
  const value = parseInt(hex.slice(1), 16);
  const color = `rgb(${(value >> 16) & 255} ${(value >> 8) & 255} ${value & 255} / ${shadow.alpha})`;
  return {
    filter: `drop-shadow(${shadow.dist * Math.cos(angle)}px ${shadow.dist * Math.sin(angle)}px ${shadow.blur / 2}px ${color})`,
  };
}

function ShapeGeometry({
  shape,
  fill,
  line,
  deck,
  master,
}: {
  shape: ShapeElement;
  fill: Fill | undefined;
  line: LineStyle | undefined;
  deck: Deck;
  master: Master;
}) {
  const id = useId().replace(/:/g, '');
  const hasFill = fill && fill.type !== 'none';
  const lineFill = line?.fill;
  const strokeColor =
    lineFill?.type === 'solid'
      ? colorHex(lineFill.color, master)
      : lineFill?.type === 'gradient'
        ? colorHex(lineFill.stops[0]?.color, master)
        : undefined;
  const lineAlpha = lineFill?.type === 'solid' ? lineFill.alpha : undefined;
  if (!hasFill && !strokeColor) return null;
  const { w, h } = shape;
  const paint = svgPaint(fill, `${id}f`, master, deck, w, h);
  const width = line?.width ?? 1;
  const head = line?.head && line.head !== 'none' ? line.head : undefined;
  const tail = line?.tail && line.tail !== 'none' ? line.tail : undefined;
  const paths = geometryPaths(shape.geom, w, h);
  const flips =
    `${shape.flipH ? `translate(${w} 0) scale(-1 1) ` : ''}${shape.flipV ? `translate(0 ${h}) scale(1 -1)` : ''}`.trim();
  return (
    <svg
      className={styles.geometry}
      width={Math.max(w, 1)}
      height={Math.max(h, 1)}
      style={shadowCss(shape, master)}
    >
      <defs>
        {paint.defs}
        {head && strokeColor && <ArrowMarker id={`${id}h`} end={head} color={strokeColor} start />}
        {tail && strokeColor && <ArrowMarker id={`${id}t`} end={tail} color={strokeColor} />}
      </defs>
      <g {...(flips ? { transform: flips } : {})}>
        {paths.map((path, index) => {
          const scale = path.space
            ? `scale(${path.space.w ? w / path.space.w : 1} ${path.space.h ? h / path.space.h : 1})`
            : undefined;
          return (
            <path
              key={index}
              d={path.d}
              fillRule="evenodd"
              fill={path.noFill ? 'none' : paint.paint}
              {...(paint.opacity !== undefined && !path.noFill
                ? { fillOpacity: paint.opacity }
                : {})}
              {...(path.noStroke || !strokeColor
                ? { stroke: 'none' }
                : {
                    stroke: strokeColor,
                    strokeWidth: width,
                    strokeLinejoin: 'round' as const,
                    ...(lineAlpha === undefined ? {} : { strokeOpacity: lineAlpha }),
                    ...(line?.dash && DASHES[line.dash](width)
                      ? { strokeDasharray: DASHES[line.dash](width) ?? '' }
                      : {}),
                    ...(head ? { markerStart: `url(#${id}h)` } : {}),
                    ...(tail ? { markerEnd: `url(#${id}t)` } : {}),
                  })}
              {...(scale ? { transform: scale, vectorEffect: 'non-scaling-stroke' as const } : {})}
            />
          );
        })}
      </g>
    </svg>
  );
}

function PictureView({
  picture,
  deck,
  master,
}: {
  picture: PictureElement;
  deck: Deck;
  master: Master;
}) {
  const media = deck.media[picture.media];
  const crop = picture.crop ?? { l: 0, t: 0, r: 0, b: 0 };
  const scaleW = 1 / Math.max(0.01, 1 - crop.l - crop.r);
  const scaleH = 1 / Math.max(0.01, 1 - crop.t - crop.b);
  const lineFill = picture.line?.fill;
  const outline =
    lineFill?.type === 'solid'
      ? `${picture.line?.width ?? 1}px solid ${colorHex(lineFill.color, master)}`
      : undefined;
  const flip = `${picture.flipH ? 'scaleX(-1) ' : ''}${picture.flipV ? 'scaleY(-1)' : ''}`.trim();
  return (
    <div
      className={styles.flat}
      style={{
        ...shadowCss(picture, master),
        ...(outline ? { outline, outlineOffset: -(picture.line?.width ?? 1) / 2 } : {}),
        ...(flip ? { transform: flip } : {}),
      }}
    >
      {media ? (
        <img
          src={mediaUrl(media)}
          alt={picture.descr ?? ''}
          draggable={false}
          style={{
            left: `${-crop.l * scaleW * 100}%`,
            top: `${-crop.t * scaleH * 100}%`,
            width: `${scaleW * 100}%`,
            height: `${scaleH * 100}%`,
          }}
        />
      ) : (
        <div className={styles.missing}>Picture not available</div>
      )}
    </div>
  );
}

function ElementContent({
  element,
  deck,
  surface,
  master,
  options,
}: {
  element: SlideElement;
  deck: Deck;
  surface: Surface;
  master: Master;
  options: SlideViewOptions;
}) {
  const number = options.number ?? 0;
  switch (element.kind) {
    case 'shape': {
      const chain = placeholderChain(deck, surface, element.ph);
      let { fill, line } = element;
      for (const ancestor of chain) {
        if (ancestor.kind !== 'shape') continue;
        fill ??= ancestor.fill;
        line ??= ancestor.line;
      }
      const slot = options.textSlot?.(element);
      return (
        <>
          <ShapeGeometry shape={element} fill={fill} line={line} deck={deck} master={master} />
          {slot ??
            (!isLineGeometry(element.geom.prst) && (
              <TextView
                deck={deck}
                surface={surface}
                ph={element.ph}
                text={element.text}
                showPrompt={!!options.editing}
                number={number}
              />
            ))}
        </>
      );
    }
    case 'picture':
      return <PictureView picture={element} deck={deck} master={master} />;
    case 'table':
      return (
        <TableView
          deck={deck}
          surface={surface}
          table={element}
          number={number}
          {...(options.cellSlot
            ? {
                cellSlot: (r: number, c: number, cell: TableCell) =>
                  options.cellSlot?.(element, r, c, cell),
              }
            : {})}
          {...(options.isCellSelected
            ? {
                isCellSelected: (r: number, c: number) =>
                  options.isCellSelected?.(element, r, c) ?? false,
              }
            : {})}
        />
      );
    case 'chart':
      return <ChartView deck={deck} surface={surface} chart={element} />;
    case 'group':
      return (
        <>
          {element.children.map((child) => (
            <ElementView
              key={child.id}
              element={child}
              deck={deck}
              surface={surface}
              master={master}
              options={options}
              origin={element}
              live
            />
          ))}
        </>
      );
  }
}

function ElementView({
  element,
  deck,
  surface,
  master,
  options,
  origin,
  live,
}: {
  element: SlideElement;
  deck: Deck;
  surface: Surface;
  master: Master;
  options: SlideViewOptions;
  origin?: { x: number; y: number };
  /** Whether it's on the surface being edited, rather than behind it. */
  live: boolean;
}) {
  const extra = options.decorate?.(element);
  const textFlip = element.kind === 'shape' && element.flipV ? 180 : 0;
  const rotate = (element.rot ?? 0) + textFlip;
  const css: CSSProperties = {
    left: element.x - (origin?.x ?? 0),
    top: element.y - (origin?.y ?? 0),
    width: element.w,
    height: element.h,
    ...(rotate ? { transform: `rotate(${element.rot ?? 0}deg)` } : {}),
    ...extra?.style,
  };
  const className = extra?.className ? `${styles.element} ${extra.className}` : styles.element;
  return (
    <div
      className={className}
      style={css}
      {...(live ? (origin ? { 'data-sub': element.id } : { 'data-el': element.id }) : {})}
      data-kind={element.kind}
    >
      <ElementContent
        element={element}
        deck={deck}
        surface={surface}
        master={master}
        options={options}
      />
    </div>
  );
}

/** The fill behind a surface: its own, or what it inherits. */
export function surfaceFill(deck: Deck, surface: Surface): Fill {
  const master = masterOf(deck, surface);
  if (isMaster(surface)) return surface.bg;
  if (surface.bg) return surface.bg;
  return layoutOf(deck, surface)?.bg ?? master.bg;
}

/** The master's and layout's own drawings, which sit behind every slide. */
function behind(deck: Deck, surface: Surface): SlideElement[] {
  if (isMaster(surface)) return [];
  const layout = layoutOf(deck, surface);
  const showLayout = isSlide(surface) && surface.showMasterShapes !== false;
  const showMaster = (isLayout(surface) || showLayout) && layout?.showMasterShapes !== false;
  const out: SlideElement[] = [];
  if (showMaster) out.push(...masterOf(deck, surface).elements.filter((each) => !each.ph));
  if (showLayout && layout) out.push(...layout.elements.filter((each) => !each.ph));
  return out;
}

export function SlideContent({ deck, surface, className, ...options }: Props) {
  const master = masterOf(deck, surface);
  return (
    <div
      className={className ? `${styles.slide} ${className}` : styles.slide}
      style={{ width: deck.size.w, height: deck.size.h }}
    >
      <div className={styles.bg} style={fillCss(surfaceFill(deck, surface), master, deck)} />
      {behind(deck, surface).map((element) => (
        <ElementView
          key={element.id}
          element={element}
          deck={deck}
          surface={surface}
          master={master}
          options={{}}
          live={false}
        />
      ))}
      {surface.elements.map((element) => (
        <ElementView
          key={element.id}
          element={element}
          deck={deck}
          surface={surface}
          master={master}
          options={options}
          live
        />
      ))}
    </div>
  );
}

/** A slide at a size, as for a thumbnail: scaled, and only redrawn when it changes. */
export const SlideThumb = memo(
  function SlideThumb({
    deck,
    surface,
    width,
    number,
  }: {
    deck: Deck;
    surface: Surface;
    width: number;
    number?: number;
  }) {
    const scale = width / deck.size.w;
    return (
      <div
        className={styles.frame}
        style={{ width, height: deck.size.h * scale }}
        aria-hidden
        inert
      >
        <div style={{ transform: `scale(${scale})`, transformOrigin: '0 0' }}>
          <SlideContent deck={deck} surface={surface} {...(number ? { number } : {})} />
        </div>
      </div>
    );
  },
  (a, b) =>
    a.surface === b.surface &&
    a.width === b.width &&
    a.number === b.number &&
    a.deck.layouts === b.deck.layouts &&
    a.deck.masters === b.deck.masters &&
    a.deck.media === b.deck.media &&
    a.deck.size === b.deck.size,
);
