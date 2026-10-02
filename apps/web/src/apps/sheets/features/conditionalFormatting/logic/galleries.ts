import type { Color } from '../../../shared/model/styles';

/** The Data Bars and Color Scales galleries' presets, in Excel's order. */

export const DATA_BAR_COLORS: readonly { label: string; color: Color }[] = [
  { label: 'Blue Data Bar', color: '#638EC6' },
  { label: 'Green Data Bar', color: '#63C384' },
  { label: 'Red Data Bar', color: '#FF555A' },
  { label: 'Orange Data Bar', color: '#FFB628' },
  { label: 'Light Blue Data Bar', color: '#008AEF' },
  { label: 'Purple Data Bar', color: '#D6007B' },
];

const RED = '#F8696B';
const YELLOW = '#FFEB84';
const GREEN = '#63BE7B';
const WHITE = '#FCFCFF';
const BLUE = '#5A8AC6';
const PALE_YELLOW = '#FFEF9C';

/** Colour scales, named highest values' colour first as Excel names them; colours lowest first. */
export const COLOR_SCALES: readonly { label: string; colors: readonly Color[] }[] = [
  { label: 'Green - Yellow - Red Color Scale', colors: [RED, YELLOW, GREEN] },
  { label: 'Red - Yellow - Green Color Scale', colors: [GREEN, YELLOW, RED] },
  { label: 'Green - White - Red Color Scale', colors: [RED, WHITE, GREEN] },
  { label: 'Red - White - Green Color Scale', colors: [GREEN, WHITE, RED] },
  { label: 'Blue - White - Red Color Scale', colors: [RED, WHITE, BLUE] },
  { label: 'Red - White - Blue Color Scale', colors: [BLUE, WHITE, RED] },
  { label: 'White - Red Color Scale', colors: [RED, WHITE] },
  { label: 'Red - White Color Scale', colors: [WHITE, RED] },
  { label: 'Green - White Color Scale', colors: [WHITE, GREEN] },
  { label: 'White - Green Color Scale', colors: [GREEN, WHITE] },
  { label: 'Green - Yellow Color Scale', colors: [PALE_YELLOW, GREEN] },
  { label: 'Yellow - Green Color Scale', colors: [GREEN, PALE_YELLOW] },
];
