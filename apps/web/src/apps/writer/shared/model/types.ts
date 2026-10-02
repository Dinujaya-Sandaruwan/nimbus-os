/**
 * Writer's document model outside the text itself: formatting properties,
 * styles, numbering, page setup and theme, shaped like the parts of a Word
 * document (`w:pPr`, `w:rPr`, `styles.xml`, `numbering.xml`, `w:sectPr`,
 * `theme1.xml`). Lengths are in points. Colours are `#rrggbb`, `auto`, or a
 * theme colour such as `accent1`, `accent1+40` (40% lighter) or
 * `accent1-25` (25% darker). Font names may be `+body` or `+heading` for
 * the theme's fonts.
 */

export type Align = 'left' | 'center' | 'right' | 'justify';

/** `auto` spacing is a multiple of single lines; the others are points. */
export type LineRule = 'auto' | 'atLeast' | 'exact';

export type BorderStyle =
  'single' | 'thick' | 'double' | 'dotted' | 'dashed' | 'dotDash' | 'triple' | 'wave' | 'none';

export interface Border {
  style: BorderStyle;
  /** Line width in points. */
  width: number;
  color: string;
  /** Gap between the border and the text, in points. */
  space: number;
}

export interface ParagraphBorders {
  top?: Border;
  bottom?: Border;
  left?: Border;
  right?: Border;
  /** Drawn between consecutive paragraphs with the same borders. */
  between?: Border;
}

export type TabAlign = 'left' | 'center' | 'right' | 'decimal' | 'bar';
export type TabLeader = 'none' | 'dot' | 'hyphen' | 'underscore' | 'middleDot';

export interface TabStop {
  /** Distance from the left margin. */
  pos: number;
  align: TabAlign;
  leader: TabLeader;
  /** Removes a stop inherited from the style. */
  clear?: boolean;
}

/**
 * A paragraph's first letter made large, as Word's `w:framePr w:dropCap`:
 * dropped into the text or standing in the left margin.
 */
export interface DropCap {
  mode: 'drop' | 'margin';
  /** How many lines the letter stands. */
  lines: number;
  /** Space between the letter and the text, in points. */
  distance: number;
  /** The letter's own font; the text's when left out. */
  font?: string;
}

export interface ParaProps {
  align?: Align;
  indentLeft?: number;
  indentRight?: number;
  /** First-line indent; negative for a hanging indent. */
  indentFirst?: number;
  spaceBefore?: number;
  spaceAfter?: number;
  /** A multiple for `auto` (1.08 is Word's default), points otherwise. */
  line?: number;
  lineRule?: LineRule;
  /** Drop the spacing between paragraphs of the same style. */
  contextualSpacing?: boolean;
  keepNext?: boolean;
  keepLines?: boolean;
  pageBreakBefore?: boolean;
  widowControl?: boolean;
  /** 0 for level-1 headings, up to 8; shown in the Navigation pane. */
  outlineLevel?: number;
  shading?: string;
  borders?: ParagraphBorders;
  tabs?: TabStop[];
  dropCap?: DropCap;
}

export type UnderlineStyle =
  | 'single'
  | 'words'
  | 'double'
  | 'thick'
  | 'dotted'
  | 'dottedHeavy'
  | 'dash'
  | 'dashHeavy'
  | 'dashLong'
  | 'dotDash'
  | 'dotDotDash'
  | 'wave'
  | 'wavyDouble'
  | 'wavyHeavy'
  | 'none';

export type VertAlign = 'superscript' | 'subscript';

/** A line drawn around each letter, as Word's Text Outline. */
export interface TextOutline {
  /** In points. */
  width: number;
  color: string;
}

/** A shadow cast by the letters, as Word's outer shadows. */
export interface TextShadow {
  color: string;
  /** How much shows, 0 to 1: Word's transparency turned around. */
  alpha: number;
  /** How soft its edge is, in points. */
  blur: number;
  /** How far it falls from the letters, in points, and which way, clockwise from the right in degrees. */
  distance: number;
  angle: number;
}

/** A soft colour around the letters, as Word's Glow. */
export interface TextGlow {
  color: string;
  alpha: number;
  /** How far it reaches, in points. */
  size: number;
}

export interface RunProps {
  font?: string;
  /** Font size in points. */
  size?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: UnderlineStyle;
  underlineColor?: string;
  strike?: boolean;
  dstrike?: boolean;
  color?: string;
  /** One of Word's highlight colours, as a hex value. */
  highlight?: string;
  shading?: string;
  /** A box drawn around the text. */
  border?: Border;
  vertAlign?: VertAlign;
  caps?: boolean;
  smallCaps?: boolean;
  hidden?: boolean;
  /** Extra space between characters, in points (negative condenses). */
  spacing?: number;
  textOutline?: TextOutline;
  shadow?: TextShadow;
  glow?: TextGlow;
}

export type StyleType = 'paragraph' | 'character' | 'table';

export type TableRegion =
  | 'wholeTable'
  | 'firstRow'
  | 'lastRow'
  | 'firstCol'
  | 'lastCol'
  | 'band1Horz'
  | 'band2Horz'
  | 'band1Vert'
  | 'band2Vert';

export interface TableBorders {
  top?: Border;
  bottom?: Border;
  left?: Border;
  right?: Border;
  insideH?: Border;
  insideV?: Border;
}

export interface TableRegionProps {
  run?: RunProps;
  para?: ParaProps;
  shading?: string;
  borders?: TableBorders;
}

export interface StyleDef {
  id: string;
  name: string;
  type: StyleType;
  basedOn?: string;
  /** The style of the paragraph that follows when Enter is pressed. */
  next?: string;
  /** The character style paired with a paragraph style, and back. */
  link?: string;
  para?: ParaProps;
  run?: RunProps;
  /** Table styles: formatting of the whole table and its regions. */
  table?: Partial<Record<TableRegion, TableRegionProps>>;
  /** Shown in the Styles gallery. */
  quick?: boolean;
  /** Sort order in the gallery and the Styles pane. */
  priority?: number;
  /** Hidden until a document uses it (Heading 3 and later). */
  unhideWhenUsed?: boolean;
  semiHidden?: boolean;
  /** Made by the user rather than built in. */
  custom?: boolean;
}

export interface Styles {
  /** Formatting every paragraph starts from (`w:docDefaults`). */
  defaults: { para: ParaProps; run: RunProps };
  byId: Record<string, StyleDef>;
}

export type NumFormat =
  | 'bullet'
  | 'decimal'
  | 'decimalZero'
  | 'lowerLetter'
  | 'upperLetter'
  | 'lowerRoman'
  | 'upperRoman'
  | 'ordinal'
  | 'cardinalText'
  | 'ordinalText'
  | 'none';

export interface NumLevel {
  format: NumFormat;
  /** Marker text with `%1`…`%9` for the level numbers, or the bullet. */
  text: string;
  start: number;
  align: 'left' | 'center' | 'right';
  /** Left indent of the text. */
  indent: number;
  /** How far the marker hangs to the left of the text. */
  hanging: number;
  suffix: 'tab' | 'space' | 'nothing';
  /** Formatting of the marker (usually a bullet font). */
  run?: RunProps;
  /** Show all levels as decimal numbers (Legal style). */
  legal?: boolean;
  /** Paragraph style bound to this level (multilevel heading lists). */
  style?: string;
}

/** A list definition (`w:abstractNum`). */
export interface AbstractNum {
  id: string;
  levels: NumLevel[];
  /** Hybrid multilevel (the usual case) or single-level. */
  multiLevel: boolean;
}

/** A list instance (`w:num`): paragraphs sharing one keep counting together. */
export interface NumInstance {
  id: string;
  abstractId: string;
  /** Restarts: level index to its start value. */
  starts?: Record<number, number>;
}

export interface Numbering {
  abstracts: Record<string, AbstractNum>;
  nums: Record<string, NumInstance>;
}

export interface NumRef {
  numId: string;
  level: number;
}

export interface Margins {
  top: number;
  bottom: number;
  left: number;
  right: number;
  /** Distance from the top edge of the page to the header. */
  header: number;
  /** Distance from the bottom edge of the page to the footer. */
  footer: number;
  gutter: number;
}

export type PageNumberFormat =
  'decimal' | 'lowerRoman' | 'upperRoman' | 'lowerLetter' | 'upperLetter';

export interface PageSetup {
  width: number;
  height: number;
  orientation: 'portrait' | 'landscape';
  margins: Margins;
  /** Left and right are inside and outside, swapped on even pages, as for a bound book. */
  mirrorMargins?: boolean;
  columns: { count: number; space: number; separator: boolean };
  /** A different header and footer on the first page. */
  titlePage: boolean;
  /** Different headers and footers on odd and even pages. */
  evenAndOdd: boolean;
  vAlign: 'top' | 'center' | 'justify' | 'bottom';
  pageNumbers: { format: PageNumberFormat; start?: number };
  lineNumbers?: { countBy: number; restart: 'page' | 'continuous' };
  borders?: { top?: Border; bottom?: Border; left?: Border; right?: Border };
}

export type HeaderKind = 'default' | 'first' | 'even';

/** Header or footer bodies as ProseMirror JSON, one per kind. */
export type HeaderSet = Partial<Record<HeaderKind, unknown>>;

export interface Theme {
  name: string;
  fonts: { major: string; minor: string };
  colors: ThemeColors;
}

export interface ThemeColors {
  dk1: string;
  lt1: string;
  dk2: string;
  lt2: string;
  accent1: string;
  accent2: string;
  accent3: string;
  accent4: string;
  accent5: string;
  accent6: string;
  hlink: string;
  folHlink: string;
}

export interface CommentReply {
  id: string;
  author: string;
  initials: string;
  date: string;
  /** Plain paragraphs of text. */
  text: string[];
}

export interface CommentThread extends CommentReply {
  resolved: boolean;
  replies: CommentReply[];
}

export interface DocProperties {
  title?: string;
  subject?: string;
  creator?: string;
  keywords?: string;
  description?: string;
  lastModifiedBy?: string;
  created?: string;
  modified?: string;
  revision?: number;
  category?: string;
  company?: string;
}

export interface DocSettings {
  /** Record insertions and deletions as tracked changes. */
  trackChanges: boolean;
  /** Default tab stop interval. */
  defaultTab: number;
  /** Two-letter-plus-region language tag for spelling, e.g. `en-US`. */
  lang: string;
  /** Read-only (Restrict Editing). */
  readOnly: boolean;
  hyphenation: boolean;
}

export interface Watermark {
  kind: 'text' | 'picture';
  text?: string;
  font?: string;
  /** Text size in points; absent sizes it to the page (Auto). */
  size?: number;
  color?: string;
  /** Picture data URL. */
  src?: string;
  /** Picture size as a fraction of its own; absent fits it to the page (Auto). */
  scale?: number;
  diagonal: boolean;
  /** Text drawn half see-through, or a picture washed out. */
  semitransparent: boolean;
}
