import type { RunProps, TextGlow, TextShadow } from './types';

/**
 * Word's text effects: the WordArt styles, and the shadows and glows Text
 * Effects offers one by one. Gradient fills, bevels and reflections have no
 * CSS for text that breaks across lines, so the styles that use them are
 * drawn in the nearest solid colours.
 */

export interface WordArtStyle {
  label: string;
  run: Pick<RunProps, 'color' | 'textOutline' | 'shadow' | 'glow'>;
}

/** Word's soft outer shadow, below and to the right. */
const SOFT: TextShadow = { color: '#000000', alpha: 0.4, blur: 3, distance: 2, angle: 45 };

const hard = (color: string): TextShadow => ({ color, alpha: 1, blur: 0, distance: 3, angle: 45 });
/** Word's glow in a colour, at 60% transparency. */
export const glowOf = (color: string, size = 5): TextGlow => ({ color, alpha: 0.4, size });
const line = (color: string, width = 0.75) => ({ width, color });

/** Insert ▸ WordArt's gallery, three rows of five as in Word. */
export const WORD_ART: WordArtStyle[] = [
  { label: 'Fill: Black, Text color 1; Shadow', run: { color: 'text1', shadow: SOFT } },
  { label: 'Fill: Blue, Accent color 1; Shadow', run: { color: 'accent1', shadow: SOFT } },
  {
    label: 'Fill: White; Outline: Orange, Accent color 2; Glow: Orange, Accent color 2',
    run: { color: 'background1', textOutline: line('accent2'), glow: glowOf('accent2') },
  },
  {
    label: 'Fill: White; Outline: Blue, Accent color 1; Shadow',
    run: { color: 'background1', textOutline: line('accent1'), shadow: SOFT },
  },
  { label: 'Fill: Gold, Accent color 4; Shadow', run: { color: 'accent4', shadow: SOFT } },
  { label: 'Fill: Gray-50%; Shadow', run: { color: 'text1+50', shadow: SOFT } },
  {
    label: 'Fill: Blue, Accent color 1; Glow: Blue, Accent color 1',
    run: { color: 'accent1', glow: glowOf('accent1') },
  },
  {
    label: 'Fill: Gold, Accent color 4; Outline: Gold, Accent color 4, Darker 50%',
    run: { color: 'accent4', textOutline: line('accent4-50', 0.5) },
  },
  {
    label: 'Fill: White; Outline: Blue, Accent color 5; Shadow',
    run: { color: 'background1', textOutline: line('accent5'), shadow: SOFT },
  },
  {
    label: 'Fill: Black, Text color 1; Outline: White, Background color 1; Shadow',
    run: { color: 'text1', textOutline: line('background1', 0.5), shadow: SOFT },
  },
  {
    label: 'Fill: Gray, Accent color 3; Hard Shadow: Gray, Accent color 3, Darker 50%',
    run: { color: 'accent3', shadow: hard('accent3-50') },
  },
  {
    label:
      'Fill: Blue, Accent color 1; Outline: White, Background color 1; Hard Shadow: Blue, Accent color 1, Darker 50%',
    run: { color: 'accent1', textOutline: line('background1', 0.5), shadow: hard('accent1-50') },
  },
  {
    label: 'Fill: White; Outline: Blue, Accent color 1; Glow: Blue, Accent color 1',
    run: { color: 'background1', textOutline: line('accent1'), glow: glowOf('accent1', 8) },
  },
  {
    label:
      'Fill: Orange, Accent color 2; Outline: White, Background color 1; Hard Shadow: Orange, Accent color 2, Darker 50%',
    run: { color: 'accent2', textOutline: line('background1', 0.5), shadow: hard('accent2-50') },
  },
  {
    label: 'Fill: Green, Accent color 6; Glow: Green, Accent color 6',
    run: { color: 'accent6', glow: glowOf('accent6') },
  },
];

/** Text Effects ▸ Shadow's outer shadows, named by where they fall. */
export const SHADOWS: { label: string; shadow: TextShadow }[] = [
  { label: 'Offset: Bottom Right', shadow: { ...SOFT, angle: 45 } },
  { label: 'Offset: Bottom', shadow: { ...SOFT, angle: 90 } },
  { label: 'Offset: Bottom Left', shadow: { ...SOFT, angle: 135 } },
  { label: 'Offset: Right', shadow: { ...SOFT, angle: 0 } },
  { label: 'Offset: Center', shadow: { ...SOFT, distance: 0, blur: 5 } },
  { label: 'Offset: Left', shadow: { ...SOFT, angle: 180 } },
  { label: 'Offset: Top Right', shadow: { ...SOFT, angle: 315 } },
  { label: 'Offset: Top', shadow: { ...SOFT, angle: 270 } },
  { label: 'Offset: Top Left', shadow: { ...SOFT, angle: 225 } },
];

/** Text Effects ▸ Glow's sizes, in points, each in the six accent colours. */
export const GLOW_SIZES = [5, 8, 11, 18];
export const GLOW_COLORS = ['accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'];

/** The effects a WordArt style replaces, so picking one clears the last one's. */
export function wordArtPatch(style: WordArtStyle) {
  return {
    color: style.run.color,
    textOutline: style.run.textOutline ?? null,
    shadow: style.run.shadow ?? null,
    glow: style.run.glow ?? null,
  };
}
