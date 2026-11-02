/**
 * A presentation as Slides keeps it: close to PresentationML's own shape so
 * a .pptx comes through whole, but in points (1 pt = 12700 EMU) and with
 * colours in the Office kit's form: `#rrggbb`, or a theme slot with a shade
 * such as `accent1+40`.
 */
import type { OfficeTheme } from '@/components/office/theme';

export type Color = string;

export type Fill =
  | { type: 'none' }
  | { type: 'solid'; color: Color; alpha?: number }
  | { type: 'gradient'; stops: GradientStop[]; angle: number; radial?: boolean }
  | { type: 'picture'; media: string; crop?: Crop; tile?: boolean };

export interface GradientStop {
  /** 0 to 1 along the gradient. */
  pos: number;
  color: Color;
  alpha?: number;
}

/** What's cut off each side of a picture, as a fraction of its size. */
export interface Crop {
  l: number;
  t: number;
  r: number;
  b: number;
}

export type Dash = 'solid' | 'dot' | 'dash' | 'lgDash' | 'dashDot' | 'sysDot' | 'sysDash';
export type ArrowEnd = 'none' | 'triangle' | 'stealth' | 'arrow' | 'oval' | 'diamond';

export interface LineStyle {
  fill?: Fill;
  /** In points. */
  width?: number;
  dash?: Dash;
  /** The arrowhead at the line's start. */
  head?: ArrowEnd;
  /** The arrowhead at the line's end. */
  tail?: ArrowEnd;
}

export interface Shadow {
  blur: number;
  dist: number;
  /** Direction in degrees, clockwise from the right. */
  dir: number;
  color: Color;
  alpha: number;
}

export interface RunProps {
  /** A font's name, or a theme font: `+mj-lt` for headings, `+mn-lt` for body. */
  font?: string;
  /** In points. */
  size?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: Color;
  highlight?: Color;
  /** Superscript above 0 and subscript below, in percent. */
  baseline?: number;
  link?: string;
  /** A field the text stands for: `slidenum`, or a `datetime` kind. */
  field?: string;
}

/** A piece of text; a run of `\n` is a line break within its paragraph. */
export interface Run extends RunProps {
  text: string;
}

export type Spacing = { pct: number } | { pts: number };

export type Bullet =
  | { type: 'none' }
  | { type: 'char'; char: string; font?: string; color?: Color; size?: number }
  | { type: 'num'; scheme: string; start?: number };

export type Align = 'l' | 'ctr' | 'r' | 'just';

export interface ParaProps {
  align?: Align;
  /** Left margin, in points. */
  marL?: number;
  /** First line's indent from the margin, usually negative for a bullet. */
  indent?: number;
  lineSpacing?: Spacing;
  spaceBefore?: Spacing;
  spaceAfter?: Spacing;
  bullet?: Bullet;
}

export type LevelStyle = ParaProps & RunProps;

export interface Para extends ParaProps {
  /** 0 to 8. */
  level?: number;
  runs: Run[];
  /** How an empty paragraph, or text typed at the end, is formatted. */
  end?: RunProps;
}

export interface BodyProps {
  anchor?: 't' | 'ctr' | 'b';
  /** Space between the shape's edge and its text, in points. */
  insets?: { l: number; t: number; r: number; b: number };
  wrap?: boolean;
  autofit?: 'none' | 'shrink' | 'resize';
  /** What shrink autofit last scaled the text to, as 0 to 1. */
  fontScale?: number;
  lineReduction?: number;
  /** vert270, vert and so on. */
  vert?: string;
}

export interface TextBody {
  body: BodyProps;
  /** The shape's own list styles by level, inherited by its paragraphs. */
  list?: LevelStyle[];
  paras: Para[];
  /** The colour the shape's style gives its text, as `<a:fontRef>` does. */
  defaultColor?: Color;
}

export interface Placeholder {
  type: string;
  idx?: number;
}

export interface Geometry {
  /** A preset's name, as `rect`, or `custom` for `paths`. */
  prst: string;
  adj?: Record<string, number>;
  paths?: CustomPath[];
}

/** A freeform: an SVG path in its own coordinate space. */
export interface CustomPath {
  w: number;
  h: number;
  d: string;
  fill?: 'none' | 'norm';
  stroke?: boolean;
}

export interface ElementBase {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Degrees, clockwise. */
  rot?: number;
  flipH?: boolean;
  flipV?: boolean;
  descr?: string;
  ph?: Placeholder;
  /** Whether a placeholder has been moved off where its layout puts it. */
  ownBox?: boolean;
}

export interface ShapeElement extends ElementBase {
  kind: 'shape';
  geom: Geometry;
  fill?: Fill;
  line?: LineStyle;
  shadow?: Shadow;
  text?: TextBody;
  /** A text box, written as `txBox="1"`: it has no fill until given one. */
  txBox?: boolean;
  /** A line or arrow, written as `<p:cxnSp>`. */
  connector?: boolean;
}

export interface PictureElement extends ElementBase {
  kind: 'picture';
  media: string;
  crop?: Crop;
  line?: LineStyle;
  shadow?: Shadow;
}

export interface TableCell {
  text: TextBody;
  fill?: Fill;
  /** Columns this cell spans, when it starts a merged cell. */
  gridSpan?: number;
  rowSpan?: number;
  /** Covered by the merged cell to its left or above. */
  hMerge?: boolean;
  vMerge?: boolean;
  anchor?: 't' | 'ctr' | 'b';
  borders?: { l?: LineStyle; r?: LineStyle; t?: LineStyle; b?: LineStyle };
}

export interface TableRow {
  h: number;
  cells: TableCell[];
}

export interface TableElement extends ElementBase {
  kind: 'table';
  cols: number[];
  rows: TableRow[];
  /** A built-in table style's GUID. */
  styleId?: string;
  firstRow?: boolean;
  firstCol?: boolean;
  lastRow?: boolean;
  bandRow?: boolean;
}

export type ChartType = 'column' | 'bar' | 'line' | 'area' | 'pie' | 'doughnut';

export interface ChartSeries {
  name: string;
  values: number[];
  color?: Color;
}

export interface ChartElement extends ElementBase {
  kind: 'chart';
  chartType: ChartType;
  grouping?: 'clustered' | 'stacked' | 'percent';
  title?: string;
  legend: 'none' | 'r' | 'b' | 't' | 'l';
  labels?: boolean;
  categories: string[];
  series: ChartSeries[];
}

export interface GroupElement extends ElementBase {
  kind: 'group';
  /** In slide coordinates, as though the group weren't rotated. */
  children: SlideElement[];
}

export type SlideElement =
  ShapeElement | PictureElement | TableElement | ChartElement | GroupElement;

export type TransitionType =
  'none' | 'cut' | 'fade' | 'push' | 'wipe' | 'split' | 'cover' | 'uncover' | 'zoom';

export type Direction = 'l' | 'r' | 'u' | 'd';

export interface Transition {
  type: TransitionType;
  dir?: Direction;
  /** Seconds. */
  duration: number;
  /** Whether a click moves on; on unless turned off. */
  advanceClick?: boolean;
  /** Moves on by itself after this many seconds. */
  advanceAfter?: number;
}

export type AnimationEffect =
  'appear' | 'fade' | 'flyIn' | 'floatIn' | 'wipe' | 'zoom' | 'bounce' | 'split';

export interface Animation {
  id: string;
  /** The element that comes in. */
  target: string;
  effect: AnimationEffect;
  dir?: Direction;
  /** On a click, with the previous animation or after it finishes. */
  trigger: 'click' | 'with' | 'after';
  /** Seconds. */
  duration: number;
  delay: number;
}

export interface Slide {
  id: string;
  layoutId: string;
  elements: SlideElement[];
  bg?: Fill;
  hidden?: boolean;
  notes?: string;
  transition?: Transition;
  animations?: Animation[];
  /** Whether the master's and layout's shapes draw; on unless turned off. */
  showMasterShapes?: boolean;
}

export interface Layout {
  id: string;
  masterId: string;
  name: string;
  /** PresentationML's layout type, as `title` or `obj`. */
  type?: string;
  bg?: Fill;
  elements: SlideElement[];
  showMasterShapes?: boolean;
}

export interface Theme extends OfficeTheme {
  /** The theme's `<a:fmtScheme>` as read from a file, kept as it was. */
  formatXml?: string;
}

/** Which of the theme's colours bg1, tx1, bg2 and tx2 mean. */
export interface ClrMap {
  bg1: 'lt1' | 'dk1' | 'lt2' | 'dk2';
  tx1: 'lt1' | 'dk1' | 'lt2' | 'dk2';
  bg2: 'lt1' | 'dk1' | 'lt2' | 'dk2';
  tx2: 'lt1' | 'dk1' | 'lt2' | 'dk2';
}

export interface Master {
  id: string;
  name: string;
  theme: Theme;
  clrMap: ClrMap;
  bg: Fill;
  elements: SlideElement[];
  txStyles: { title: LevelStyle[]; body: LevelStyle[]; other: LevelStyle[] };
}

export interface Media {
  id: string;
  mime: string;
  ext: string;
  bytes: Uint8Array;
}

export interface DeckProps {
  title?: string;
  creator?: string;
  created?: string;
  modified?: string;
  lastModifiedBy?: string;
}

export interface Deck {
  size: { w: number; h: number };
  masters: Master[];
  layouts: Layout[];
  slides: Slide[];
  media: Record<string, Media>;
  defaultStyle: LevelStyle[];
  props: DeckProps;
}

/** What's being edited: a slide, or in Slide Master view a layout or the master. */
export type Surface = Slide | Layout | Master;
